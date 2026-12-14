'use client';
import Link from 'next/link';
import { useActionState } from 'react';
import { FormMessage, Logo, TextField } from '@/components/ui';
import { SubmitButton } from '@/components/ui/client';
import { initialActionState } from '@/lib/errors';
import { signUp } from '../actions';

export function SignupForm({ next }: { next: string }) {
  const [state, action] = useActionState(signUp, initialActionState);
  const fe = state.fieldErrors ?? {};
  return (
    <>
      <div className="bl-stack-sm">
        <Logo size={36} />
        <h1 className="bl-h1" style={{ marginTop: 16 }}>Crie sua conta</h1>
        <p className="bl-muted" style={{ margin: 0 }}>
          Depois você cadastra seu estabelecimento ou seu atendimento como profissional autônomo.
        </p>
      </div>
      <form action={action} className="bl-stack" noValidate>
        <input type="hidden" name="next" value={next} />
        <TextField label="Nome completo" name="full_name" autoComplete="name" error={fe.full_name} />
        <TextField label="E-mail" name="email" type="email" autoComplete="email" inputMode="email" error={fe.email} />
        <TextField label="Senha" name="password" type="password" autoComplete="new-password" hint="Mínimo de 8 caracteres, com letras e números." error={fe.password} />
        <div className="bl-field">
          <label className="bl-check">
            <input type="checkbox" name="terms" aria-invalid={fe.terms ? true : undefined} />
            <span>
              Li e aceito os <Link href="/termos" target="_blank">Termos de Uso</Link> e a{' '}
              <Link href="/privacidade" target="_blank">Política de Privacidade</Link>.
            </span>
          </label>
          {fe.terms && <span className="bl-error-text" role="alert">{fe.terms}</span>}
        </div>
        <FormMessage state={state} />
        <SubmitButton block>Criar conta</SubmitButton>
      </form>
      <p className="bl-muted" style={{ textAlign: 'center', margin: 0 }}>
        Já tem conta? <Link href="/entrar">Entrar</Link>
      </p>
    </>
  );
}
