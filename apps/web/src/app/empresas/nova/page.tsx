import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { Logo } from '@/components/ui';
import { requireUser } from '@/lib/supabase/server';
import { SPECIALTIES } from '@/lib/catalog';
import { NewCompanyForm } from './new-company-form';

export const metadata: Metadata = { title: 'Cadastrar negócio' };

export default async function NewCompanyPage() {
  await requireUser();
  return (
    <main className="bl-auth-main" style={{ minHeight: '100dvh', background: 'var(--bl-neutral-bg)' }}>
      <div className="bl-auth-card" style={{ maxWidth: 560 }}>
        <div className="bl-row">
          <Link href="/empresas?trocar=1" className="bl-row bl-body-sm"><ArrowLeft size={16} aria-hidden /> Voltar</Link>
          <span className="bl-spacer" />
          <Logo size={24} />
        </div>
        <div className="bl-stack-sm">
          <h1 className="bl-h1">Cadastre seu negócio</h1>
          <p className="bl-muted" style={{ margin: 0 }}>Você poderá completar endereço, serviços e horários em seguida.</p>
        </div>
        <NewCompanyForm specialties={[...SPECIALTIES]} />
      </div>
    </main>
  );
}
