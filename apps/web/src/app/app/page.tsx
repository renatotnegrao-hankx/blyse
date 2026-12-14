'use client';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { CalendarDays, CheckCircle2, Circle, Clock3 } from 'lucide-react';
import { collection, query, where } from 'firebase/firestore';
import { Alert, Badge, Card, EmptyState, Skeleton } from '@/components/ui';
import { requireFb } from '@/lib/firebase';
import { useLiveQuery } from '@/lib/live';
import { useCompany, useSession } from '@/lib/session';

type Step = { label: string; done: boolean; href?: string; phase?: number };

function Dashboard() {
  const { company, member, can } = useCompany();
  const { user } = useSession();
  const bemvindo = useSearchParams().get('bemvindo');
  const go = (path: string) => `/app/${path}?e=${company.id}`;
  const db = requireFb().db;
  const canTeam = can('team.view') || can('users.manage');

  const units = useLiveQuery<{ street?: string; city?: string }>(() => collection(db, `companies/${company.id}/units`), `units-${company.id}`);
  const members = useLiveQuery(
    () => (canTeam ? query(collection(db, `companies/${company.id}/members`), where('status', '==', 'active')) : null),
    `members-${company.id}-${canTeam}`,
  );

  const steps: Step[] = [
    { label: 'Dados do negócio (telefone e documento)', done: Boolean(company.phone && company.document), href: can('settings.manage') ? go('configuracoes') : undefined },
    { label: 'Endereço da unidade principal', done: units.rows.some((u) => u.street && u.city), href: can('units.manage') ? go('unidades') : undefined },
    ...(company.kind === 'establishment'
      ? [{ label: 'Convidar a equipe', done: members.rows.length > 1, href: can('users.manage') ? go('usuarios') : undefined }]
      : []),
    { label: 'Cadastrar serviços, preços e duração', done: false, phase: 2 },
    { label: 'Horários de funcionamento e agenda', done: false, phase: 2 },
    { label: 'Agendamento online', done: false, phase: 2 },
  ];
  const doneCount = steps.filter((s) => s.done).length;
  const firstName = (member.displayName || user?.displayName || '').split(' ')[0];

  return (
    <>
      <div className="bl-page-header">
        <div className="bl-stack-sm">
          <h1 className="bl-h1">{firstName ? `Olá, ${firstName}!` : 'Início'}</h1>
          <span className="bl-muted">{company.tradeName}</span>
        </div>
      </div>

      {bemvindo && <Alert tone="success">Negócio cadastrado! Complete a implantação abaixo para começar a atender pelo Blyse.</Alert>}

      <div className="bl-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))' }}>
        <Card title="Implantação" action={<Badge tone={doneCount === steps.length ? 'success' : 'brand'}>{doneCount}/{steps.length}</Badge>} className="bl-stack">
          {units.loading ? (
            <div className="bl-stack-sm"><Skeleton /><Skeleton /><Skeleton /></div>
          ) : (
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
          )}
        </Card>

        <Card title="Seu negócio" className="bl-stack">
          <dl className="bl-stack-sm" style={{ margin: 0 }}>
            <div><dt className="bl-stat-label">Unidades</dt><dd className="bl-stat-value" style={{ margin: 0 }}>{units.loading ? '–' : units.rows.length}</dd></div>
            {canTeam && (
              <div><dt className="bl-stat-label">Pessoas na equipe</dt><dd className="bl-stat-value" style={{ margin: 0 }}>{members.loading ? '–' : members.rows.length}</dd></div>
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

export default function DashboardPage() {
  return <Suspense><Dashboard /></Suspense>;
}
