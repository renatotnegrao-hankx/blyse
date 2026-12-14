import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { UserPlus } from 'lucide-react';
import { Alert, Logo } from '@/components/ui';
import { SubmitButton } from '@/components/ui/client';
import { requireUser } from '@/lib/supabase/server';
import { friendlyError } from '@/lib/errors';
import { ROLE_LABEL } from '@/lib/nav';

export const metadata: Metadata = { title: 'Convite' };

type Preview = { company_name: string; role: string; email: string; status: 'open' | 'used' | 'expired' | 'revoked' };

async function accept(fd: FormData) {
  'use server';
  const token = String(fd.get('token') ?? '');
  const { supabase } = await requireUser();
  const { data, error } = await supabase.rpc('accept_invitation', { p_token: token });
  if (error || !data) redirect(`/convite/${encodeURIComponent(token)}?erro=${encodeURIComponent(friendlyError(error))}`);
  redirect(`/app/${data as string}`);
}

export default async function InvitePage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ erro?: string }> }) {
  const { token } = await params;
  const { erro } = await searchParams;
  const { supabase, user } = await requireUser();
  const { data } = await supabase.rpc('invitation_preview', { p_token: token });
  const inv = (data as Preview[] | null)?.[0];
  const wrongEmail = inv && user.email && inv.email.toLowerCase() !== user.email.toLowerCase();

  return (
    <main className="bl-auth-main" style={{ minHeight: '100dvh', background: 'var(--bl-neutral-bg)' }}>
      <div className="bl-auth-card bl-card">
        <Logo size={28} />
        {!inv ? (
          <>
            <h1 className="bl-h2">Convite não encontrado</h1>
            <p className="bl-muted" style={{ margin: 0 }}>Confira se o link está completo ou peça um novo convite à empresa.</p>
            <Link className="bl-btn bl-btn--secondary" href="/empresas">Ir para o início</Link>
          </>
        ) : (
          <>
            <div className="bl-empty-icon"><UserPlus size={24} aria-hidden /></div>
            <h1 className="bl-h2">Você foi convidado(a) para {inv.company_name}</h1>
            <p className="bl-muted" style={{ margin: 0 }}>Perfil de acesso: <strong>{ROLE_LABEL[inv.role] ?? inv.role}</strong></p>
            {erro && <Alert tone="danger">{erro}</Alert>}
            {inv.status === 'expired' && <Alert tone="warning">Este convite expirou. Peça um novo à empresa.</Alert>}
            {inv.status === 'used' && <Alert tone="info">Este convite já foi utilizado.</Alert>}
            {inv.status === 'revoked' && <Alert tone="warning">Este convite foi cancelado pela empresa.</Alert>}
            {inv.status === 'open' && wrongEmail && (
              <Alert tone="warning">
                O convite foi enviado para outro e-mail. Entre com a conta de <strong>{inv.email}</strong> para aceitar.
              </Alert>
            )}
            {inv.status === 'open' && !wrongEmail && (
              <form action={accept}>
                <input type="hidden" name="token" value={token} />
                <SubmitButton block>Aceitar convite</SubmitButton>
              </form>
            )}
            <Link href="/empresas?trocar=1" className="bl-body-sm" style={{ textAlign: 'center' }}>Agora não</Link>
          </>
        )}
      </div>
    </main>
  );
}
