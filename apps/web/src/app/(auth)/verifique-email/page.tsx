import type { Metadata } from 'next';
import Link from 'next/link';
import { MailCheck } from 'lucide-react';
import { ResendForm } from './resend-form';

export const metadata: Metadata = { title: 'Verifique seu e-mail' };

export default async function VerifyEmailPage({ searchParams }: { searchParams: Promise<{ email?: string }> }) {
  const { email = '' } = await searchParams;
  return (
    <>
      <div className="bl-empty-icon"><MailCheck size={26} aria-hidden /></div>
      <div className="bl-stack-sm">
        <h1 className="bl-h1">Confirme seu e-mail</h1>
        <p className="bl-muted" style={{ margin: 0 }}>
          Enviamos um link de confirmação{email ? <> para <strong>{email}</strong></> : null}. Abra o e-mail e toque no link para ativar sua conta.
        </p>
      </div>
      {email && <ResendForm email={email} />}
      <p className="bl-muted" style={{ margin: 0 }}>Já confirmou? <Link href="/entrar">Entrar</Link></p>
    </>
  );
}
