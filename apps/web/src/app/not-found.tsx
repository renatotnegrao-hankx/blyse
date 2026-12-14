import Link from 'next/link';
import { Logo } from '@/components/ui';

export default function NotFound() {
  return (
    <main className="bl-auth-main" style={{ minHeight: '100dvh' }}>
      <div className="bl-auth-card" style={{ textAlign: 'center', alignItems: 'center' }}>
        <Logo size={36} />
        <h1 className="bl-h1">Página não encontrada</h1>
        <p className="bl-muted">O endereço não existe ou você não tem acesso a ele.</p>
        <Link className="bl-btn bl-btn--primary" href="/empresas">Voltar ao início</Link>
      </div>
    </main>
  );
}
