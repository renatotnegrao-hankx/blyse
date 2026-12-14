'use client';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useActionState } from 'react';
import { createUserWithEmailAndPassword, sendEmailVerification, updateProfile } from 'firebase/auth';
import { FormMessage, Logo, TextField } from '@/components/ui';
import { SubmitButton } from '@/components/ui/client';
import { friendlyError, initialActionState, type ActionState } from '@/lib/errors';
import { call, requireFb } from '@/lib/firebase';
import { siteUrl } from '@/lib/env';
import { TERMS_VERSION } from '@/lib/legal';
import { RedirectIfSignedIn } from '@/lib/session';
import { isValidEmail, passwordProblem, safeNext } from '@/lib/validation';

export function SignupForm() {
  const next = useSearchParams().get('next') ?? '';
  const router = useRouter();
  const [state, action] = useActionState(async (_: ActionState, fd: FormData): Promise<ActionState> => {
    const fullName = String(fd.get('full_name') ?? '').trim();
    const email = String(fd.get('email') ?? '').trim().toLowerCase();
    const password = String(fd.get('password') ?? '');
    const fieldErrors: Record<string, string> = {};
    if (fullName.length < 3) fieldErrors.full_name = 'Informe seu nome completo.';
    if (!isValidEmail(email)) fieldErrors.email = 'E-mail inválido.';
    const pw = passwordProblem(password);
    if (pw) fieldErrors.password = pw;
    if (fd.get('terms') !== 'on') fieldErrors.terms = 'É preciso aceitar os termos para continuar.';
    if (Object.keys(fieldErrors).length) return { ok: false, message: 'Revise os campos destacados.', fieldErrors };

    try {
      const { auth } = requireFb();
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      await updateProfile(cred.user, { displayName: fullName });
      // nome no perfil + aceite dos termos (LGPD) registrados no servidor
      await call('completeSignup', { fullName, termsVersion: TERMS_VERSION });
      await sendEmailVerification(cred.user, { url: `${siteUrl()}${safeNext(next)}` });
      router.replace('/verifique-email');
      return { ok: true, message: null };
    } catch (e) {
      return { ok: false, message: friendlyError(e, 'Não foi possível criar a conta.') };
    }
  }, initialActionState);
  const fe = state.fieldErrors ?? {};

  return (
    <RedirectIfSignedIn>
      <div className="bl-stack-sm">
        <Logo size={36} />
        <h1 className="bl-h1" style={{ marginTop: 16 }}>Crie sua conta</h1>
        <p className="bl-muted" style={{ margin: 0 }}>
          Depois você cadastra seu estabelecimento ou seu atendimento como profissional autônomo.
        </p>
      </div>
      <form action={action} className="bl-stack" noValidate>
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
    </RedirectIfSignedIn>
  );
}
