'use client';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect } from 'react';
import { Building2, ChevronRight, Plus } from 'lucide-react';
import { signOut } from 'firebase/auth';
import { Alert, Badge, EmptyState, Logo, Skeleton } from '@/components/ui';
import { requireFb } from '@/lib/firebase';
import { ROLE_LABEL } from '@/lib/nav';
import { RequireAuth, useMyCompanies, useSession } from '@/lib/session';
import { friendlyError } from '@/lib/errors';

function Companies() {
  const { user } = useSession();
  const { loading, error, companies } = useMyCompanies();
  const router = useRouter();
  const trocar = useSearchParams().get('trocar');

  // Com uma única empresa, vai direto para o painel (exceto se pediu para trocar)
  useEffect(() => {
    if (!loading && companies.length === 1 && !trocar) router.replace(`/app?e=${companies[0]!.companyId}`);
  }, [loading, companies, trocar, router]);

  const name = user?.displayName?.split(' ')[0];
  return (
    <main className="bl-auth-main" style={{ minHeight: '100dvh', background: 'var(--bl-neutral-bg)' }}>
      <div className="bl-auth-card" style={{ maxWidth: 520 }}>
        <div className="bl-row">
          <Logo size={30} />
          <span className="bl-spacer" />
          <button className="bl-btn bl-btn--ghost bl-btn--sm" onClick={() => signOut(requireFb().auth).then(() => router.replace('/entrar'))}>Sair</button>
        </div>
        <div className="bl-stack-sm">
          <h1 className="bl-h1">{name ? `Olá, ${name}!` : 'Olá!'}</h1>
          <p className="bl-muted" style={{ margin: 0 }}>
            {companies.length ? 'Escolha onde você quer trabalhar agora.' : 'Vamos configurar seu negócio no Blyse.'}
          </p>
        </div>

        {error ? <Alert tone="danger">{friendlyError(error, 'Não foi possível carregar suas empresas.')}</Alert> : null}
        {loading ? (
          <div className="bl-stack-sm"><Skeleton height={80} /><Skeleton height={80} /></div>
        ) : companies.length === 0 ? (
          <div className="bl-card">
            <EmptyState
              icon={<Building2 size={26} />}
              title="Nenhuma empresa ainda"
              description="Cadastre seu salão, estúdio ou seu atendimento como profissional autônomo. Se você recebeu um convite, abra o link enviado pela empresa."
              action={<Link className="bl-btn bl-btn--primary" href="/empresas/nova"><Plus size={18} aria-hidden /> Cadastrar meu negócio</Link>}
            />
          </div>
        ) : (
          <nav className="bl-stack-sm" aria-label="Suas empresas">
            {companies.map((c) => (
              <Link key={c.companyId} href={`/app?e=${c.companyId}`} className="bl-company">
                <span className="bl-company-logo" aria-hidden>{c.companyName.slice(0, 1).toUpperCase()}</span>
                <span className="bl-stack-sm" style={{ gap: 2, flex: 1 }}>
                  <strong>{c.companyName}</strong>
                  <span className="bl-row" style={{ gap: 6 }}>
                    <Badge tone={c.role === 'owner' ? 'brand' : 'neutral'}>{ROLE_LABEL[c.role]}</Badge>
                    {c.companyKind === 'autonomous' && <Badge>Autônomo</Badge>}
                  </span>
                </span>
                <ChevronRight size={20} className="bl-muted" aria-hidden />
              </Link>
            ))}
            <Link href="/empresas/nova" className="bl-btn bl-btn--secondary" style={{ marginTop: 8 }}>
              <Plus size={18} aria-hidden /> Cadastrar outro negócio
            </Link>
          </nav>
        )}
      </div>
    </main>
  );
}

export default function CompaniesPage() {
  return (
    <RequireAuth>
      <Suspense><Companies /></Suspense>
    </RequireAuth>
  );
}
