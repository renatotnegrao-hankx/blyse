import type { Metadata } from 'next';
import Link from 'next/link';
import { History } from 'lucide-react';
import { Alert, Badge, Card } from '@/components/ui';
import { getCompanyContext } from '@/lib/data';
import { SPECIALTIES } from '@/lib/catalog';
import { CompanyForm, type CompanyValues } from './company-form';

export const metadata: Metadata = { title: 'Configurações' };

export default async function SettingsPage({ params }: { params: Promise<{ companyId: string }> }) {
  const { companyId } = await params;
  const { company, permissions } = await getCompanyContext(companyId);
  const canEdit = permissions.has('settings.manage');
  const trialEnds = company.trial_ends_at ? new Date(company.trial_ends_at as string) : null;

  return (
    <>
      <div className="bl-page-header">
        <div className="bl-stack-sm">
          <h1 className="bl-h1">Configurações</h1>
          <span className="bl-muted">Dados da empresa e preferências.</span>
        </div>
        <span className="bl-spacer" />
        {permissions.has('audit.view') && (
          <Link href={`/app/${companyId}/configuracoes/auditoria`} className="bl-btn bl-btn--secondary"><History size={18} aria-hidden /> Registro de alterações</Link>
        )}
      </div>
      {!canEdit && <Alert tone="info">Você pode consultar estes dados, mas somente quem gerencia a empresa pode alterá-los.</Alert>}

      <Card title="Dados da empresa">
        <CompanyForm company={company as unknown as CompanyValues} specialties={[...SPECIALTIES]} readOnly={!canEdit} />
      </Card>

      <Card title="Plano" flat>
        <div className="bl-row">
          <Badge tone="brand">{company.plan_code === 'trial' ? 'Período de avaliação' : String(company.plan_code)}</Badge>
          {trialEnds && company.plan_code === 'trial' && <span className="bl-muted">até {trialEnds.toLocaleDateString('pt-BR')}</span>}
          <span className="bl-spacer" />
          <span className="bl-caption bl-muted">Assinatura e cobrança pelo Mercado Pago chegam na Fase 4.</span>
        </div>
      </Card>
    </>
  );
}
