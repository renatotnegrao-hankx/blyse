'use client';
import Link from 'next/link';
import { useActionState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { sendPasswordResetEmail } from 'firebase/auth';
import { FormMessage, TextField } from '@/components/ui';
import { SubmitButton } from '@/components/ui/client';
import { friendlyError, initialActionState, type ActionState } from '@/lib/errors';
import { requireFb } from '@/lib/firebase';
import { siteUrl } from '@/lib/env';
import { isValidEmail } from '@/lib/validation';

export default function RecoverPage() {
  const [state, action] = useActionState(async (_: ActionState, fd: FormData): Promise<ActionState> => {
    const email = String(fd.get('email') ?? '').trim().toLowerCase();
    if (!isValidEmail(email)) return { ok: false, message: 'Informe um e-mail válido.' };
    try {
      await sendPasswordResetEmail(requireFb().auth, email, { url: `${siteUrl()}/entrar` });
    } catch (e) {
      const code = (e as { code?: string }).code;
      // não revela se o e-mail tem conta; só informa erros de limite/conexão
      if (code === 'auth/too-many-requests' || code === 'auth/network-request-failed') return { ok: false, message: friendlyError(e) };
    }
    return { ok: true, message: 'Se houver uma conta com este e-mail, você receberá um link para criar uma nova senha.' };
  }, initialActionState);

  return (
    <>
      <Link href="/entrar" className="bl-row bl-body-sm"><ArrowLeft size={16} aria-hidden /> Voltar</Link>
      <div className="bl-stack-sm">
        <h1 className="bl-h1">Recuperar senha</h1>
        <p className="bl-muted" style={{ margin: 0 }}>Informe seu e-mail e enviaremos um link para criar uma nova senha.</p>
      </div>
      <form action={action} className="bl-stack" noValidate>
        <TextField label="E-mail" name="email" type="email" autoComplete="email" inputMode="email" />
        <FormMessage state={state} />
        <SubmitButton block>Enviar link</SubmitButton>
      </form>
    </>
  );
}
