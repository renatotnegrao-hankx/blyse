'use server';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { friendlyError, type ActionState } from '@/lib/errors';
import { isValidEmail, passwordProblem, safeNext } from '@/lib/validation';
import { siteUrl } from '@/lib/env';
import { TERMS_VERSION } from '@/lib/legal';

const str = (fd: FormData, k: string) => String(fd.get(k) ?? '').trim();

export async function signIn(_: ActionState, fd: FormData): Promise<ActionState> {
  const email = str(fd, 'email').toLowerCase();
  const password = String(fd.get('password') ?? '');
  if (!isValidEmail(email) || !password) return { ok: false, message: 'Informe e-mail e senha.' };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { ok: false, message: friendlyError(error, 'Não foi possível entrar.') };
  redirect(safeNext(str(fd, 'next')));
}

export async function signUp(_: ActionState, fd: FormData): Promise<ActionState> {
  const fullName = str(fd, 'full_name');
  const email = str(fd, 'email').toLowerCase();
  const password = String(fd.get('password') ?? '');
  const fieldErrors: Record<string, string> = {};
  if (fullName.length < 3) fieldErrors.full_name = 'Informe seu nome completo.';
  if (!isValidEmail(email)) fieldErrors.email = 'E-mail inválido.';
  const pw = passwordProblem(password);
  if (pw) fieldErrors.password = pw;
  if (fd.get('terms') !== 'on') fieldErrors.terms = 'É preciso aceitar os termos para continuar.';
  if (Object.keys(fieldErrors).length) return { ok: false, message: 'Revise os campos destacados.', fieldErrors };

  const supabase = await createClient();
  const next = safeNext(str(fd, 'next'));
  const { error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { full_name: fullName, terms_version: TERMS_VERSION },
      emailRedirectTo: `${siteUrl()}/auth/confirmar?next=${encodeURIComponent(next)}`,
    },
  });
  if (error) return { ok: false, message: friendlyError(error, 'Não foi possível criar a conta.') };
  redirect(`/verifique-email?email=${encodeURIComponent(email)}`);
}

export async function requestPasswordReset(_: ActionState, fd: FormData): Promise<ActionState> {
  const email = str(fd, 'email').toLowerCase();
  if (!isValidEmail(email)) return { ok: false, message: 'Informe um e-mail válido.' };
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${siteUrl()}/auth/confirmar?next=/redefinir-senha`,
  });
  if (error && error.status === 429) return { ok: false, message: friendlyError(error) };
  // Mesma resposta exista ou não a conta (não revela e-mails cadastrados)
  return { ok: true, message: 'Se houver uma conta com este e-mail, você receberá um link para criar uma nova senha.' };
}

export async function updatePassword(_: ActionState, fd: FormData): Promise<ActionState> {
  const password = String(fd.get('password') ?? '');
  const confirm = String(fd.get('confirm') ?? '');
  const pw = passwordProblem(password);
  if (pw) return { ok: false, message: pw, fieldErrors: { password: pw } };
  if (password !== confirm) return { ok: false, message: 'As senhas não conferem.', fieldErrors: { confirm: 'As senhas não conferem.' } };

  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return { ok: false, message: 'O link expirou. Solicite a recuperação novamente.' };
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { ok: false, message: friendlyError(error, 'Não foi possível alterar a senha.') };
  redirect('/empresas?senha=alterada');
}

export async function resendConfirmation(_: ActionState, fd: FormData): Promise<ActionState> {
  const email = str(fd, 'email').toLowerCase();
  if (!isValidEmail(email)) return { ok: false, message: 'E-mail inválido.' };
  const supabase = await createClient();
  const { error } = await supabase.auth.resend({ type: 'signup', email, options: { emailRedirectTo: `${siteUrl()}/auth/confirmar` } });
  if (error) return { ok: false, message: friendlyError(error, 'Não foi possível reenviar agora.') };
  return { ok: true, message: 'Enviamos um novo e-mail de confirmação.' };
}
