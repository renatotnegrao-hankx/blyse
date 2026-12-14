import type { Metadata } from 'next';
import Link from 'next/link';
import { Alert, Logo } from '@/components/ui';
import { TERMS_VERSION } from '@/lib/legal';

export const metadata: Metadata = { title: 'Política de Privacidade' };

export default function Page() {
  return (
    <main className="bl-content" style={{ maxWidth: 760 }}>
      <Link href="/"><Logo size={28} /></Link>
      <h1 className="bl-h1">Política de Privacidade</h1>
      <Alert tone="warning">
        Texto jurídico pendente: este documento precisa ser redigido e revisado por advogado(a) antes da
        publicação comercial do Blyse (LGPD: controlador, operador, finalidades, bases legais, retenção,
        compartilhamento com Google Firebase, Mercado Pago e Meta/WhatsApp, e canal do encarregado).
      </Alert>
      <p className="bl-muted">Versão de referência registrada no aceite: <strong>{TERMS_VERSION}</strong></p>
    </main>
  );
}
