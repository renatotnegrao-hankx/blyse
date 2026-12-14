'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { MailCheck } from 'lucide-react';
import { sendEmailVerification, signOut } from 'firebase/auth';
import { Alert, Button } from '@/components/ui';
import { friendlyError } from '@/lib/errors';
import { requireFb } from '@/lib/firebase';
import { siteUrl } from '@/lib/env';
import { RequireAuth, useSession } from '@/lib/session';

function VerifyEmail() {
  const { user } = useSession();
  const router = useRouter();
  const [busy, setBusy] = useState<'resend' | 'check' | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function resend() {
    setBusy('resend');
    try {
      await sendEmailVerification(user!, { url: `${siteUrl()}/empresas` });
      setMsg({ ok: true, text: 'Enviamos um novo e-mail de confirmação.' });
    } catch (e) {
      setMsg({ ok: false, text: friendlyError(e, 'Não foi possível reenviar agora.') });
    } finally {
      setBusy(null);
    }
  }

  async function check() {
    setBusy('check');
    try {
      await user!.reload();
      if (requireFb().auth.currentUser?.emailVerified) {
        await requireFb().auth.currentUser!.getIdToken(true); // atualiza o token com email_verified
        router.replace('/empresas');
      } else {
        setMsg({ ok: false, text: 'Ainda não identificamos a confirmação. Abra o link do e-mail e tente de novo.' });
      }
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <div className="bl-empty-icon"><MailCheck size={26} aria-hidden /></div>
      <div className="bl-stack-sm">
        <h1 className="bl-h1">Confirme seu e-mail</h1>
        <p className="bl-muted" style={{ margin: 0 }}>
          Enviamos um link de confirmação para <strong>{user?.email}</strong>. Abra o e-mail e toque no link para ativar sua conta.
        </p>
      </div>
      {msg && <Alert tone={msg.ok ? 'success' : 'warning'}>{msg.text}</Alert>}
      <Button onClick={check} loading={busy === 'check'} block>Já confirmei</Button>
      <Button variant="secondary" onClick={resend} loading={busy === 'resend'} block>Reenviar e-mail</Button>
      <Button variant="ghost" onClick={() => signOut(requireFb().auth).then(() => router.replace('/entrar'))}>Usar outra conta</Button>
    </>
  );
}

export default function VerifyEmailPage() {
  return (
    <RequireAuth verified={false}>
      <VerifyEmail />
    </RequireAuth>
  );
}
