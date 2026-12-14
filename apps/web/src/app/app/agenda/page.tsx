'use client';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { Timestamp, collection, query, where } from 'firebase/firestore';
import { Alert, Button, Card, EmptyState, SelectField, Skeleton } from '@/components/ui';
import { Modal } from '@/components/ui/client';
import { AppointmentDetails } from '@/components/agenda/appointment-details';
import { MonthGrid, TimeGrid, type Column } from '@/components/agenda/calendar';
import { NewAppointment, type NewAppointmentInitial } from '@/components/agenda/new-appointment';
import { Waitlist, markWaitScheduled } from '@/components/agenda/waitlist';
import {
  STATUS, addDaysISO, formatBRL, formatDateBR, hhmm, startOfWeekISO, todayISO,
  type Appointment, type Professional, type Service, type TimeOff, type WaitItem, type WeekHours,
} from '@/lib/agenda';
import { requireFb } from '@/lib/firebase';
import { useLiveQuery } from '@/lib/live';
import { useCompany } from '@/lib/session';

type View = 'day' | 'week' | 'month' | 'list' | 'waitlist';
const TZ_OFFSET_SAFETY = 36 * 3_600_000;

function Agenda() {
  const { company, can, member } = useCompany();
  const db = requireFb().db;
  const router = useRouter();
  const params = useSearchParams();
  const viewAll = can('agenda.view_all');
  const viewOwn = !viewAll && can('agenda.view_own');
  const manageAll = can('agenda.manage');
  const manageOwn = can('agenda.manage_own');

  const [view, setView] = useState<View>('day');
  const [date, setDate] = useState(todayISO());
  const [proFilter, setProFilter] = useState<string>(viewAll ? 'all' : member.uid);
  const [creating, setCreating] = useState<NewAppointmentInitial | null>(null);
  const [opened, setOpened] = useState<Appointment | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  // abre "novo agendamento" vindo do perfil do cliente (?novo=1&cliente=ID)
  useEffect(() => {
    if (params.get('novo') === '1') {
      setCreating({ date: todayISO(), clientId: params.get('cliente') ?? undefined });
      router.replace(`/app/agenda?e=${company.id}`);
    }
  }, [params, router, company.id]);

  const prosQ = useLiveQuery<Omit<Professional, 'id'>>(() => collection(db, `companies/${company.id}/professionals`), `pros-${company.id}`);
  const svcQ = useLiveQuery<Omit<Service, 'id'>>(() => collection(db, `companies/${company.id}/services`), `svc-${company.id}`);
  const pros = useMemo(() => prosQ.rows.filter((p) => p.inAgenda && p.active !== false).sort((a, b) => a.displayName.localeCompare(b.displayName, 'pt-BR')) as Professional[], [prosQ.rows]);
  const services = svcQ.rows as Service[];
  const business = (company.businessHours ?? {}) as WeekHours;

  // semana precisa de um profissional
  const weekPro = proFilter !== 'all' ? proFilter : pros[0]?.uid ?? '';
  const range = useMemo(() => {
    if (view === 'week') { const s = startOfWeekISO(date); return [s, addDaysISO(s, 6)] as const; }
    if (view === 'month') { const m = date.slice(0, 7); return [`${m}-01`, `${m}-31`] as const; }
    return [date, date] as const;
  }, [view, date]);

  const appts = useLiveQuery<Omit<Appointment, 'id'>>(() => {
    if (view === 'waitlist' || (!viewAll && !viewOwn)) return null;
    const base = collection(db, `companies/${company.id}/appointments`);
    const onlyPro = viewOwn ? member.uid : view === 'week' ? weekPro : proFilter !== 'all' ? proFilter : null;
    const conds = [where('date', '>=', range[0]), where('date', '<=', range[1])];
    return onlyPro ? query(base, where('professionalUid', '==', onlyPro), ...conds) : query(base, ...conds);
  }, `ap-${company.id}-${view}-${range[0]}-${range[1]}-${proFilter}-${weekPro}-${viewOwn}`);

  const offs = useLiveQuery<Omit<TimeOff, 'id'>>(() => {
    if (!['day', 'week'].includes(view) || (!viewAll && !viewOwn && !can('team.manage'))) return null;
    const base = collection(db, `companies/${company.id}/timeOff`);
    const from = Timestamp.fromMillis(Date.parse(`${range[0]}T00:00:00Z`) - TZ_OFFSET_SAFETY);
    return viewAll || can('team.manage') ? query(base, where('endAt', '>', from)) : query(base, where('professionalUid', '==', member.uid), where('endAt', '>', from));
  }, `off-${company.id}-${view}-${range[0]}-${viewOwn}`);

  const rows = appts.rows as Appointment[];
  const canBookFor = (uid: string) => manageAll || (manageOwn && uid === member.uid);

  const columns: Column[] = useMemo(() => {
    if (view === 'day') {
      const list = viewOwn ? pros.filter((p) => p.uid === member.uid) : proFilter === 'all' ? pros : pros.filter((p) => p.uid === proFilter);
      return list.map((p) => ({ key: p.uid, title: p.displayName, date, pro: p }));
    }
    if (view === 'week') {
      const p = pros.find((x) => x.uid === (viewOwn ? member.uid : weekPro));
      if (!p) return [];
      const s = startOfWeekISO(date);
      return Array.from({ length: 7 }, (_, i) => addDaysISO(s, i)).map((d) => ({ key: d, title: formatDateBR(d, { weekday: 'short', day: '2-digit', month: '2-digit' }), date: d, pro: p }));
    }
    return [];
  }, [view, pros, proFilter, date, weekPro, viewOwn, member.uid]);

  const counts = useMemo(() => {
    const m = new Map<string, number>();
    rows.filter((a) => a.status !== 'cancelled').forEach((a) => m.set(a.date, (m.get(a.date) ?? 0) + 1));
    return m;
  }, [rows]);

  const step = (dir: 1 | -1) => {
    if (view === 'week') setDate(addDaysISO(date, 7 * dir));
    else if (view === 'month') {
      const [y, mo] = date.split('-').map(Number) as [number, number];
      const d = new Date(Date.UTC(y, mo - 1 + dir, 1, 12));
      setDate(d.toISOString().slice(0, 10));
    } else setDate(addDaysISO(date, dir));
  };
  const title = view === 'month'
    ? formatDateBR(date, { month: 'long', year: 'numeric' })
    : view === 'week'
      ? `${formatDateBR(startOfWeekISO(date), { day: '2-digit', month: 'short' })} – ${formatDateBR(addDaysISO(startOfWeekISO(date), 6), { day: '2-digit', month: 'short', year: 'numeric' })}`
      : formatDateBR(date, { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' });

  const [waitItem, setWaitItem] = useState<WaitItem | null>(null);
  const dayList = rows.filter((a) => a.date === date).sort((a, b) => a.startMin - b.startMin || a.professionalName.localeCompare(b.professionalName));
  const dayTotal = dayList.filter((a) => a.status !== 'cancelled' && a.status !== 'no_show').reduce((s, a) => s + a.priceCents, 0);

  if (!viewAll && !viewOwn) {
    return <Card><EmptyState icon={<CalendarDays size={26} />} title="Sem acesso à agenda" description="Peça a quem administra a empresa para liberar." /></Card>;
  }
  return (
    <>
      <div className="bl-page-header">
        <div className="bl-stack-sm">
          <h1 className="bl-h1">Agenda</h1>
          <span className="bl-muted" style={{ textTransform: 'capitalize' }}>{view === 'waitlist' ? 'Lista de espera' : title}</span>
        </div>
        <span className="bl-spacer" />
        {(manageAll || manageOwn) && <Button icon={<Plus size={18} />} onClick={() => { setMsg(null); setCreating({ date: view === 'day' ? date : todayISO() }); }}>Novo agendamento</Button>}
      </div>
      {msg && <Alert tone="success">{msg}</Alert>}
      {appts.error ? <Alert tone="danger">Não foi possível carregar a agenda.</Alert> : null}

      <div className="bl-toolbar">
        <div className="bl-tabs" role="group" aria-label="Visualização">
          {([['day', 'Dia'], ['week', 'Semana'], ['month', 'Mês'], ['list', 'Lista'], ...(viewAll ? [['waitlist', 'Espera']] : [])] as Array<[View, string]>).map(([v, l]) => (
            <button key={v} aria-pressed={view === v} onClick={() => setView(v)}>{l}</button>
          ))}
        </div>
        {view !== 'waitlist' && (
          <>
            <Button variant="secondary" size="sm" aria-label="Anterior" onClick={() => step(-1)}><ChevronLeft size={18} /></Button>
            <Button variant="secondary" size="sm" onClick={() => setDate(todayISO())}>Hoje</Button>
            <Button variant="secondary" size="sm" aria-label="Próximo" onClick={() => step(1)}><ChevronRight size={18} /></Button>
            <input type="date" className="bl-input" style={{ maxWidth: 170, minHeight: 36 }} aria-label="Ir para a data" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
            {viewAll && (
              <div style={{ minWidth: 200 }}>
                <SelectField label="Profissional" name="pf" value={view === 'week' ? weekPro : proFilter} onChange={(e) => setProFilter(e.target.value)}
                  options={[...(view === 'week' ? [] : [{ value: 'all', label: 'Todos os profissionais' }]), ...pros.map((p) => ({ value: p.uid, label: p.displayName }))]} />
              </div>
            )}
          </>
        )}
      </div>

      {view === 'waitlist' ? (
        <Waitlist services={services} professionals={pros} onSchedule={(w) => { setWaitItem(w); setCreating({ date: w.preferredDate ?? todayISO(), professionalUid: w.professionalUid ?? undefined, clientId: w.clientId ?? undefined, serviceId: w.serviceId ?? undefined, waitlistId: w.id }); }} />
      ) : prosQ.loading || appts.loading && !rows.length ? (
        <Card><Skeleton height={300} /></Card>
      ) : pros.length === 0 ? (
        <Card><EmptyState icon={<CalendarDays size={26} />} title="Nenhum profissional na agenda" description="Marque quem atende em Usuários e permissões e configure os horários em Profissionais." /></Card>
      ) : view === 'month' ? (
        <MonthGrid month={date.slice(0, 7)} counts={counts} onPick={(d) => { setDate(d); setView('day'); }} />
      ) : view === 'list' ? (
        <Card title={`${dayList.length} atendimento(s)`} action={can('reports.view') || viewAll ? <span className="bl-muted bl-body-sm">Previsto: {formatBRL(dayTotal)}</span> : undefined} flat>
          {dayList.length === 0 ? <EmptyState icon={<CalendarDays size={26} />} title="Nenhum atendimento neste dia" /> : dayList.map((a) => (
            <button key={a.id} type="button" className="bl-list-item" style={{ all: 'unset', boxSizing: 'border-box', display: 'flex', gap: 12, alignItems: 'center', width: '100%', padding: '12px 4px', borderBottom: '1px solid var(--bl-neutral-border)', cursor: 'pointer' }} onClick={() => setOpened(a)}>
              <strong style={{ minWidth: 92 }}>{hhmm(a.startMin)}–{hhmm(a.endMin)}</strong>
              <span style={{ flex: 1 }}><strong>{a.clientName}</strong><div className="bl-caption bl-muted">{a.services.map((s) => s.name).join(' + ')} · {a.professionalName}</div></span>
              <span className={`bl-badge bl-badge--${STATUS[a.status].tone === 'neutral' ? '' : STATUS[a.status].tone}`}>{STATUS[a.status].label}</span>
            </button>
          ))}
        </Card>
      ) : columns.length === 0 ? (
        <Card><EmptyState icon={<CalendarDays size={26} />} title="Escolha um profissional" /></Card>
      ) : (
        <TimeGrid columns={columns} appts={rows} offs={offs.rows as TimeOff[]} business={business}
          canBook={(c) => canBookFor(c.pro.uid)} onOpen={setOpened}
          onSlot={(c, min) => { setMsg(null); setCreating({ date: c.date, time: hhmm(min), professionalUid: c.pro.uid }); }} />
      )}

      <Modal open={creating !== null} onClose={() => { setCreating(null); setWaitItem(null); }} title="Novo agendamento" wide>
        {creating && (
          <NewAppointment initial={creating} services={services} professionals={pros}
            onDone={async (m) => {
              if (m && creating.waitlistId) await markWaitScheduled(company.id, creating.waitlistId).catch(() => undefined);
              if (m && waitItem && !creating.clientId) setMsg(`${m} Lembre de confirmar o cadastro de ${waitItem.clientName}.`);
              else if (m) setMsg(m);
              setCreating(null);
              setWaitItem(null);
            }} />
        )}
      </Modal>
      <Modal open={opened !== null} onClose={() => setOpened(null)} title="Atendimento" wide>
        {opened && <AppointmentDetails appt={rows.find((a) => a.id === opened.id) ?? opened} professionals={pros} onDone={(m) => { setOpened(null); if (m) setMsg(m); }} />}
      </Modal>
    </>
  );
}

export default function AgendaPage() {
  return <Suspense><Agenda /></Suspense>;
}
