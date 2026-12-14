'use client';
import Link from 'next/link';
import { useActionState } from 'react';
import { Alert, FormMessage, Logo, TextField } from '@/components/ui';
import { SubmitButton } from '@/components/ui/client';
import { initialActionState } from '@/lib/errors';
import { signIn } from '../actions';

export function LoginForm({ next, linkError }: { next: string; linkError: boolean }) {
  const [state, action] = useActionState(signIn, initialActionState);
  return (
    <>
      <div className="bl-stack-sm">
        <Logo size={36} />
        <h1 className="bl-h1" style={{ marginTop: 16 }}>Acesse sua conta</h1>
        <p className="bl-muted" style={{ margin: 0 }}>Entre para gerenciar seu negócio.</p>
      </div>
      {linkError && <Alert tone="warning">O link expirou ou já foi usado. Entre ou solicite um novo.</Alert>}
      <form action={action} className="bl-stack" noValidate>
        <input type="hidden" name="next" value={next} />
        <TextField label="E-mail" name="email" type="email" autoComplete="email" inputMode="email" placeholder="voce@email.com" />
        <TextField label="Senha" name="password" type="password" autoComplete="current-password" />
        <div style={{ textAlign: 'right', marginTop: -8 }}>
          <Link href="/recuperar-senha" className="bl-body-sm">Esqueci minha senha</Link>
        </div>
        <FormMessage state={state} />
        <SubmitButton block>Entrar</SubmitButton>
      </form>
      <p className="bl-muted" style={{ textAlign: 'center', margin: 0 }}>
        Ainda não usa o Blyse? <Link href={`/criar-conta${next ? `?next=${encodeURIComponent(next)}` : ''}`}>Criar conta</Link>
      </p>
    </>
  );
}
