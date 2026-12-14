'use client';
import Link from 'next/link';
import { useActionState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { FormMessage, TextField } from '@/components/ui';
import { SubmitButton } from '@/components/ui/client';
import { initialActionState } from '@/lib/errors';
import { requestPasswordReset } from '../actions';

export default function RecoverPage() {
  const [state, action] = useActionState(requestPasswordReset, initialActionState);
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
