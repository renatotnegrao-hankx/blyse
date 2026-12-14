import { NextResponse, type NextRequest } from 'next/server';
import type { EmailOtpType } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/server';
import { safeNext } from '@/lib/validation';

/**
 * Destino dos links enviados por e-mail (confirmação de cadastro, recuperação de senha).
 * Aceita o fluxo PKCE (?code=) e o fluxo por token (?token_hash=&type=).
 */
export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const next = safeNext(url.searchParams.get('next'));
  const supabase = await createClient();

  const code = url.searchParams.get('code');
  const tokenHash = url.searchParams.get('token_hash');
  const type = url.searchParams.get('type') as EmailOtpType | null;

  let ok = false;
  if (code) {
    ok = !(await supabase.auth.exchangeCodeForSession(code)).error;
  } else if (tokenHash && type) {
    ok = !(await supabase.auth.verifyOtp({ token_hash: tokenHash, type })).error;
  }
  if (!ok) return NextResponse.redirect(new URL('/entrar?erro=link', url.origin));

  // Registra o aceite dos termos feito no cadastro (LGPD)
  const { data } = await supabase.auth.getUser();
  const termsVersion = data.user?.user_metadata?.terms_version;
  if (typeof termsVersion === 'string' && termsVersion) {
    await supabase.rpc('accept_terms', { p_version: termsVersion });
  }
  return NextResponse.redirect(new URL(next, url.origin));
}
