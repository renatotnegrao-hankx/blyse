'use client';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { useEffect, useState } from 'react';
import { UserPlus } from 'lucide-react';
import { Alert, Button, Logo, Skeleton } from '@/components/ui';
import { call } from '@/lib/firebase';
import { friendlyError } from '@/lib/errors';
import { ROLE_LABEL } from '@/lib/nav';
import { RequireAuth, useSession } from '@/lib/session';

type Preview = { companyName: string; role: string; email: string; status: 'open' | 'used' | 'expired' | 'revoked' } | null;

function Invite() {
  const token = useSearchParams().get('t') ?? '';
  const { user } = useSession();
  const router = useRouter();
  const [inv, setInv] = useState<Preview | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    call<Preview>('invitationPreview', { token }).then(setInv, (e) => {
      setInv(null);
      setError(friendlyError(e));
    });
  }, [token]);

  async function accept() {
    setBusy(true);
    setError(null);
    try {
      const { companyId } = await call<{ companyId: string }>('acceptInvitation', { token });
      router.replace(`/app?e=${companyId}`);
    } catch (e) {
      setError(friendlyError(e, 'Não foi possível aceitar o convite.'));
      setBusy(false);
    }
  }

  const wrongEmail = inv && user?.email && inv.email.toLowerCase() !== user.email.toLowerCase();
  return (
    <main className="bl-auth-main" style={{ minHeight: '100dvh', background: 'var(--bl-neutral-bg)' }}>
      <div className="bl-auth-card bl-card">
        <Logo size={28} />
        {inv === undefined ? (
          <><Skeleton height={28} width="80%" /><Skeleton height={44} /></>
        ) : !inv ? (
          <>
            <h1 className="bl-h2">Convite não encontrado</h1>
            <p className="bl-muted" style={{ margin: 0 }}>Confira se o link está completo ou peça um novo convite à empresa.</p>
            {error && <Alert tone="danger">{error}</Alert>}
            <Link className="bl-btn bl-btn--secondary" href="/empresas">Ir para o início</Link>
          </>
        ) : (
          <>
            <div className="bl-empty-icon"><UserPlus size={24} aria-hidden /></div>
            <h1 className="bl-h2">Você foi convidado(a) para {inv.companyName}</h1>
            <p className="bl-muted" style={{ margin: 0 }}>Perfil de acesso: <strong>{ROLE_LABEL[inv.role] ?? inv.role}</strong></p>
            {error && <Alert tone="danger">{error}</Alert>}
            {inv.status === 'expired' && <Alert tone="warning">Este convite expirou. Peça um novo à empresa.</Alert>}
            {inv.status === 'used' && <Alert tone="info">Este convite já foi utilizado.</Alert>}
            {inv.status === 'revoked' && <Alert tone="warning">Este convite foi cancelado pela empresa.</Alert>}
            {inv.status === 'open' && wrongEmail && (
              <Alert tone="warning">O convite foi enviado para outro e-mail. Entre com a conta de <strong>{inv.email}</strong> para aceitar.</Alert>
            )}
            {inv.status === 'open' && !wrongEmail && <Button block loading={busy} onClick={accept}>Aceitar convite</Button>}
            <Link href="/empresas?trocar=1" className="bl-body-sm" style={{ textAlign: 'center' }}>Agora não</Link>
          </>
        )}
      </div>
    </main>
  );
}

export default function InvitePage() {
  return (
    <RequireAuth>
      <Suspense><Invite /></Suspense>
    </RequireAuth>
  );
}
