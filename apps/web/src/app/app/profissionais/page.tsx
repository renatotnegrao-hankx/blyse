'use client';
import Link from 'next/link';
import { ChevronRight, UserRoundCog } from 'lucide-react';
import { collection } from 'firebase/firestore';
import { Alert, Avatar, Badge, Card, EmptyState, Skeleton } from '@/components/ui';
import { WEEKDAYS_SHORT, type Professional } from '@/lib/agenda';
import { requireFb } from '@/lib/firebase';
import { useLiveQuery } from '@/lib/live';
import { useCompany } from '@/lib/session';

function hoursSummary(p: Omit<Professional, 'id'>) {
  const days = (['1', '2', '3', '4', '5', '6', '0'] as const).filter((d) => (p.workingHours?.[d] ?? []).length);
  if (!days.length) return 'Segue o horário de funcionamento';
  return days.map((d) => WEEKDAYS_SHORT[+d]).join(', ');
}

export default function ProfessionalsPage() {
  const { company, can } = useCompany();
  const db = requireFb().db;
  const pros = useLiveQuery<Omit<Professional, 'id'>>(() => collection(db, `companies/${company.id}/professionals`), `pros-${company.id}`);
  const list = pros.rows.filter((p) => p.inAgenda).sort((a, b) => a.displayName.localeCompare(b.displayName, 'pt-BR'));

  return (
    <>
      <div className="bl-page-header">
        <div className="bl-stack-sm">
          <h1 className="bl-h1">Profissionais</h1>
          <span className="bl-muted">Horários de trabalho, folgas, férias e especialidades de quem atende.</span>
        </div>
      </div>
      {pros.error ? <Alert tone="danger">Não foi possível carregar os profissionais.</Alert> : null}
      <Alert tone="info">
        Para incluir alguém na agenda, marque <strong>“Atende clientes na agenda”</strong> em{' '}
        <Link href={`/app/usuarios?e=${company.id}`}>Usuários e permissões</Link>.
      </Alert>
      {pros.loading ? (
        <Card><Skeleton height={60} /></Card>
      ) : list.length === 0 ? (
        <Card><EmptyState icon={<UserRoundCog size={26} />} title="Nenhum profissional na agenda" description="Convide sua equipe ou marque quem atende em Usuários e permissões." /></Card>
      ) : (
        <Card flat>
          {list.map((p) => (
            <Link key={p.uid} href={`/app/profissionais/pessoa?e=${company.id}&uid=${p.uid}`} className="bl-list-item" style={{ color: 'inherit', textDecoration: 'none' }}>
              <span style={{ width: 6, alignSelf: 'stretch', borderRadius: 4, background: p.color || 'var(--bl-brand-magenta)' }} aria-hidden />
              <Avatar name={p.displayName} />
              <span style={{ flex: 1, minWidth: 0 }}>
                <strong>{p.displayName}</strong>
                <div className="bl-caption bl-muted">{hoursSummary(p)}{p.specialties?.length ? ` · ${p.specialties.join(', ')}` : ''}</div>
              </span>
              {p.active === false ? <Badge>Fora da agenda</Badge> : <Badge tone="success">Atendendo</Badge>}
              {p.acceptsOnline !== false && p.active !== false && <Badge tone="brand">Online</Badge>}
              {can('team.manage') && <ChevronRight size={18} aria-hidden />}
            </Link>
          ))}
        </Card>
      )}
    </>
  );
}
