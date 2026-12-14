'use client';
import Link from 'next/link';
import { History } from 'lucide-react';
import { Alert, Badge, Card } from '@/components/ui';
import { SPECIALTIES } from '@/lib/catalog';
import { useCompany } from '@/lib/session';
import { CompanyForm } from './company-form';
import { ScheduleSettings } from './schedule-settings';

export default function SettingsPage() {
  const { company, can } = useCompany();
  const canEdit = can('settings.manage');
  const trialEnds = company.trialEndsAt ? company.trialEndsAt.toDate() : null;

  return (
    <>
      <div className="bl-page-header">
        <div className="bl-stack-sm">
          <h1 className="bl-h1">Configurações</h1>
          <span className="bl-muted">Dados da empresa e preferências.</span>
        </div>
        <span className="bl-spacer" />
        {can('audit.view') && (
          <Link href={`/app/configuracoes/auditoria?e=${company.id}`} className="bl-btn bl-btn--secondary"><History size={18} aria-hidden /> Registro de alterações</Link>
        )}
      </div>
      {!canEdit && <Alert tone="info">Você pode consultar estes dados, mas somente quem gerencia a empresa pode alterá-los.</Alert>}

      <Card title="Dados da empresa">
        <CompanyForm key={company.updatedAt?.toString?.() ?? company.id} company={company} specialties={[...SPECIALTIES]} readOnly={!canEdit} />
      </Card>

      <ScheduleSettings key={company.updatedAt?.toString?.() ?? company.id} />

      <Card title="Plano" flat>
        <div className="bl-row">
          <Badge tone="brand">{company.planCode === 'trial' ? 'Período de avaliação' : company.planCode}</Badge>
          {trialEnds && company.planCode === 'trial' && <span className="bl-muted">até {trialEnds.toLocaleDateString('pt-BR')}</span>}
          <span className="bl-spacer" />
          <span className="bl-caption bl-muted">Assinatura e cobrança pelo Mercado Pago chegam na Fase 4.</span>
        </div>
      </Card>
    </>
  );
}
