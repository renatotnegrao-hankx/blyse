import type { Metadata } from 'next';
import Link from 'next/link';
import { CalendarDays, CheckCircle2, Circle, Clock3 } from 'lucide-react';
import { Alert, Badge, Card, EmptyState } from '@/components/ui';
import { getCompanyContext } from '@/lib/data';

export const metadata: Metadata = { title: 'Início' };

type Step = { label: string; done: boolean; href?: string; phase?: number };

export default async function DashboardPage({ params, searchParams }: { params: Promise<{ companyId: string }>; searchParams: Promise<{ bemvindo?: string }> }) {
  const { companyId } = await params;
  const { bemvindo } = await searchParams;
  const { supabase, company, permissions, profile } = await getCompanyContext(companyId);
  const base = `/app/${companyId}`;

  const [units, members] = await Promise.all([
    supabase.from('units').select('id, street, city, active', { count: 'exact' }).eq('company_id', companyId),
    permissions.has('team.view') || permissions.has('users.manage')
      ? supabase.from('memberships').select('id', { count: 'exact', head: true }).eq('company_id', companyId).eq('status', 'active')
      : Promise.resolve({ count: null }),
  ]);
  const unitList = units.data ?? [];
  const canSettings = permissions.has('settings.manage');

  const steps: Step[] = [
    { label: 'Dados do negócio (telefone e documento)', done: Boolean(company.phone && company.document), href: canSettings ? `${base}/configuracoes` : undefined },
    { label: 'Endereço da unidade principal', done: unitList.some((u) => u.street && u.city), href: permissions.has('units.manage') ? `${base}/unidades` : undefined },
    ...(company.kind === 'establishment'
      ? [{ label: 'Convidar a equipe', done: (members.count ?? 0) > 1, href: permissions.has('users.manage') ? `${base}/usuarios` : undefined }]
      : []),
    { label: 'Cadastrar serviços, preços e duração', done: false, phase: 2 },
    { label: 'Horários de funcionamento e agenda', done: false, phase: 2 },
    { label: 'Agendamento online', done: false, phase: 2 },
  ];
  const doneCount = steps.filter((s) => s.done).length;
  const firstName = profile?.full_name?.split(' ')[0];

  return (
    <>
      <div className="bl-page-header">
        <div className="bl-stack-sm">
          <h1 className="bl-h1">{firstName ? `Olá, ${firstName}!` : 'Início'}</h1>
          <span className="bl-muted">{company.trade_name as string}</span>
        </div>
      </div>

      {bemvindo && <Alert tone="success">Negócio cadastrado! Complete a implantação abaixo para começar a atender pelo Blyse.</Alert>}

      <div className="bl-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))' }}>
        <Card title="Implantação" action={<Badge tone={doneCount === steps.length ? 'success' : 'brand'}>{doneCount}/{steps.length}</Badge>} className="bl-stack">
          <ol className="bl-stack-sm" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
            {steps.map((s) => (
              <li key={s.label} className="bl-row" style={{ flexWrap: 'nowrap', alignItems: 'flex-start' }}>
                {s.done ? (
                  <CheckCircle2 size={20} color="var(--bl-feedback-success)" aria-label="Concluído" />
                ) : s.phase ? (
                  <Clock3 size={20} color="var(--bl-neutral-gray)" aria-label="Em breve" />
                ) : (
                  <Circle size={20} color="var(--bl-neutral-border-strong)" aria-label="Pendente" />
                )}
                <span style={{ flex: 1 }}>
                  {s.href && !s.done ? <Link href={s.href}>{s.label}</Link> : <span className={s.phase ? 'bl-muted' : undefined}>{s.label}</span>}
                </span>
                {s.phase && <Badge>Fase {s.phase}</Badge>}
              </li>
            ))}
          </ol>
        </Card>

        <Card title="Seu negócio" className="bl-stack">
          <dl className="bl-stack-sm" style={{ margin: 0 }}>
            <div><dt className="bl-stat-label">Unidades</dt><dd className="bl-stat-value" style={{ margin: 0 }}>{units.count ?? unitList.length}</dd></div>
            {members.count !== null && (
              <div><dt className="bl-stat-label">Pessoas na equipe</dt><dd className="bl-stat-value" style={{ margin: 0 }}>{members.count}</dd></div>
            )}
          </dl>
        </Card>
      </div>

      <Card title="Agenda de hoje">
        <EmptyState
          icon={<CalendarDays size={26} />}
          title="A agenda chega na próxima fase"
          description="Faturamento do dia, próximos agendamentos e ocupação aparecerão aqui com dados reais assim que agenda e financeiro forem liberados (Fases 2 e 3)."
        />
      </Card>
    </>
  );
}
