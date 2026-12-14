'use client';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useActionState } from 'react';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { Alert, FormMessage, Logo, TextField } from '@/components/ui';
import { SubmitButton } from '@/components/ui/client';
import { friendlyError, initialActionState, type ActionState } from '@/lib/errors';
import { requireFb } from '@/lib/firebase';
import { RedirectIfSignedIn } from '@/lib/session';
import { isValidEmail, safeNext } from '@/lib/validation';

export function LoginForm() {
  const sp = useSearchParams();
  const next = sp.get('next') ?? '';
  const linkError = sp.get('erro') === 'link';
  const router = useRouter();
  const [state, action] = useActionState(async (_: ActionState, fd: FormData): Promise<ActionState> => {
    const email = String(fd.get('email') ?? '').trim().toLowerCase();
    const password = String(fd.get('password') ?? '');
    if (!isValidEmail(email) || !password) return { ok: false, message: 'Informe e-mail e senha.' };
    try {
      const cred = await signInWithEmailAndPassword(requireFb().auth, email, password);
      router.replace(cred.user.emailVerified ? safeNext(next) : '/verifique-email');
      return { ok: true, message: null };
    } catch (e) {
      return { ok: false, message: friendlyError(e, 'Não foi possível entrar.') };
    }
  }, initialActionState);

  return (
    <RedirectIfSignedIn>
      <div className="bl-stack-sm">
        <Logo size={36} />
        <h1 className="bl-h1" style={{ marginTop: 16 }}>Acesse sua conta</h1>
        <p className="bl-muted" style={{ margin: 0 }}>Entre para gerenciar seu negócio.</p>
      </div>
      {linkError && <Alert tone="warning">O link expirou ou já foi usado. Entre ou solicite um novo.</Alert>}
      <form action={action} className="bl-stack" noValidate>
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
    </RedirectIfSignedIn>
  );
}
