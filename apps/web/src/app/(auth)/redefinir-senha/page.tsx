'use client';
import { useActionState } from 'react';
import { FormMessage, TextField } from '@/components/ui';
import { SubmitButton } from '@/components/ui/client';
import { initialActionState } from '@/lib/errors';
import { updatePassword } from '../actions';

export default function ResetPage() {
  const [state, action] = useActionState(updatePassword, initialActionState);
  const fe = state.fieldErrors ?? {};
  return (
    <>
      <div className="bl-stack-sm">
        <h1 className="bl-h1">Nova senha</h1>
        <p className="bl-muted" style={{ margin: 0 }}>Escolha uma nova senha para sua conta.</p>
      </div>
      <form action={action} className="bl-stack" noValidate>
        <TextField label="Nova senha" name="password" type="password" autoComplete="new-password" hint="Mínimo de 8 caracteres, com letras e números." error={fe.password} />
        <TextField label="Confirmar senha" name="confirm" type="password" autoComplete="new-password" error={fe.confirm} />
        <FormMessage state={state} />
        <SubmitButton block>Salvar nova senha</SubmitButton>
      </form>
    </>
  );
}
