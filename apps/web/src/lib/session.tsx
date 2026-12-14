'use client';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { collectionGroup, doc, onSnapshot, query, where, type DocumentData } from 'firebase/firestore';
import { fb } from './firebase';
import { Alert, Logo, Skeleton } from '@/components/ui';
import type { Role } from './catalog.generated';

// ------------------------------------------------------------------ sessão
type Session = { user: User | null; ready: boolean; configured: boolean };
const SessionCtx = createContext<Session>({ user: null, ready: false, configured: true });

export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<Session>({ user: null, ready: false, configured: true });
  useEffect(() => {
    const s = fb();
    if (!s) {
      setState({ user: null, ready: true, configured: false });
      return;
    }
    return onAuthStateChanged(s.auth, (user) => setState({ user, ready: true, configured: true }));
  }, []);
  return <SessionCtx.Provider value={state}>{children}</SessionCtx.Provider>;
}

export const useSession = () => useContext(SessionCtx);

export function FullPageLoading() {
  return (
    <main className="bl-auth-main" style={{ minHeight: '100dvh' }} aria-busy="true" aria-label="Carregando">
      <div className="bl-auth-card"><Logo size={32} /><Skeleton height={20} width="70%" /><Skeleton height={44} /></div>
    </main>
  );
}

function ConfigPending() {
  return (
    <main className="bl-auth-main" style={{ minHeight: '100dvh' }}>
      <div className="bl-auth-card">
        <Logo size={32} />
        <h1 className="bl-h1">Configuração pendente</h1>
        <Alert tone="warning">Preencha as variáveis NEXT_PUBLIC_FIREBASE_* em apps/web/.env.local (veja .env.example) e reinicie o painel.</Alert>
      </div>
    </main>
  );
}

/** Exige login (e e-mail confirmado, se pedido); senão redireciona. */
export function RequireAuth({ children, verified = true }: { children: ReactNode; verified?: boolean }) {
  const { user, ready, configured } = useSession();
  const router = useRouter();
  const pathname = usePathname();
  useEffect(() => {
    if (!ready || !configured) return;
    if (!user) router.replace(`/entrar?next=${encodeURIComponent(pathname + window.location.search)}`);
    else if (verified && !user.emailVerified) router.replace('/verifique-email');
  }, [ready, configured, user, verified, router, pathname]);
  if (!configured) return <ConfigPending />;
  if (!ready || !user || (verified && !user.emailVerified)) return <FullPageLoading />;
  return <>{children}</>;
}

/** Telas de acesso: quem já está logado vai para as empresas. */
export function RedirectIfSignedIn({ children }: { children: ReactNode }) {
  const { user, ready, configured } = useSession();
  const router = useRouter();
  useEffect(() => {
    if (ready && user) router.replace(user.emailVerified ? '/empresas' : '/verifique-email');
  }, [ready, user, router]);
  if (!configured) return <ConfigPending />;
  if (!ready || user) return <FullPageLoading />;
  return <>{children}</>;
}

// ------------------------------------------------------------------ vínculos
export type Member = {
  uid: string; role: Role; status: 'active' | 'suspended' | 'removed'; isProfessional: boolean;
  perms: string[]; overrides: Record<string, boolean>; displayName: string; email: string;
  companyName: string; companySlug: string; companyKind: 'establishment' | 'autonomous';
};
export type MyCompany = Member & { companyId: string };

/** Minhas empresas em tempo real (consulta collectionGroup em members). */
export function useMyCompanies() {
  const { user } = useSession();
  const [state, setState] = useState<{ loading: boolean; error: unknown; companies: MyCompany[] }>({ loading: true, error: null, companies: [] });
  useEffect(() => {
    const s = fb();
    if (!s || !user) return;
    const q = query(collectionGroup(s.db, 'members'), where('uid', '==', user.uid));
    return onSnapshot(
      q,
      (snap) => {
        const companies = snap.docs
          .map((d) => ({ ...(d.data() as Member), companyId: d.ref.parent.parent!.id }))
          .filter((m) => m.status === 'active')
          .sort((a, b) => a.companyName.localeCompare(b.companyName, 'pt-BR'));
        setState({ loading: false, error: null, companies });
      },
      (error) => setState({ loading: false, error, companies: [] }),
    );
  }, [user]);
  return state;
}

// ------------------------------------------------------------------ empresa atual
export type Company = DocumentData & {
  id: string; tradeName: string; legalName: string | null; slug: string; kind: 'establishment' | 'autonomous';
  document: string | null; email: string | null; phone: string | null; specialties: string[]; planCode: string;
  trialEndsAt?: { toDate(): Date } | null;
};
type CompanyState = { company: Company; member: Member; permissions: Set<string> };
const CompanyCtx = createContext<CompanyState | null>(null);

export function CompanyProvider({ companyId, children }: { companyId: string; children: ReactNode }) {
  const { user } = useSession();
  const [member, setMember] = useState<Member | null | undefined>(undefined);
  const [company, setCompany] = useState<Company | null | undefined>(undefined);

  useEffect(() => {
    const s = fb();
    if (!s || !user) return;
    const unsubMember = onSnapshot(
      doc(s.db, `companies/${companyId}/members/${user.uid}`),
      (snap) => setMember(snap.exists() ? (snap.data() as Member) : null),
      () => setMember(null),
    );
    const unsubCompany = onSnapshot(
      doc(s.db, `companies/${companyId}`),
      (snap) => setCompany(snap.exists() ? ({ id: snap.id, ...snap.data() } as Company) : null),
      () => setCompany(null), // sem acesso (não é membro ou foi suspenso)
    );
    return () => {
      unsubMember();
      unsubCompany();
    };
  }, [companyId, user]);

  const value = useMemo<CompanyState | null>(() => {
    if (!member || !company || member.status !== 'active') return null;
    const permissions = new Set(member.role === 'owner' ? ['*', ...member.perms] : member.perms);
    return { company, member, permissions };
  }, [member, company]);

  if (member === undefined || company === undefined) return <FullPageLoading />;
  if (!value) {
    return (
      <main className="bl-auth-main" style={{ minHeight: '100dvh' }}>
        <div className="bl-auth-card">
          <Logo size={32} />
          <h1 className="bl-h1">Sem acesso a esta empresa</h1>
          <Alert tone="warning">O endereço não existe, seu acesso foi suspenso ou você não faz parte desta empresa.</Alert>
          <a className="bl-btn bl-btn--primary" href="/empresas">Voltar às minhas empresas</a>
        </div>
      </main>
    );
  }
  return <CompanyCtx.Provider value={value}>{children}</CompanyCtx.Provider>;
}

export function useCompany() {
  const ctx = useContext(CompanyCtx);
  if (!ctx) throw new Error('useCompany fora de CompanyProvider');
  const can = (key: string) => ctx.member.role === 'owner' || ctx.permissions.has(key);
  return { ...ctx, can };
}
