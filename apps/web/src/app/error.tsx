'use client';
import { Alert, Button, Logo } from '@/components/ui';

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const config = error.message.startsWith('Configuração pendente');
  return (
    <main className="bl-auth-main" style={{ minHeight: '100dvh' }}>
      <div className="bl-auth-card">
        <Logo size={32} />
        <h1 className="bl-h1">{config ? 'Configuração pendente' : 'Algo deu errado'}</h1>
        <Alert tone={config ? 'warning' : 'danger'}>
          {config ? error.message : 'Não foi possível carregar esta página. Tente novamente em instantes.'}
          {error.digest && <div className="bl-caption">Código: {error.digest}</div>}
        </Alert>
        {!config && <Button onClick={reset}>Tentar novamente</Button>}
      </div>
    </main>
  );
}
