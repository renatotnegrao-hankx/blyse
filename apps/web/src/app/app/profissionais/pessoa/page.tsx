'use client';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ArrowLeft, CalendarOff, Plus } from 'lucide-react';
import { collection, doc, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import { Alert, Avatar, Badge, Button, Card, EmptyState, SelectField, Skeleton, TextField } from '@/components/ui';
import { ConfirmButton, Modal } from '@/components/ui/client';
import { WeekHoursEditor, weekHoursProblem } from '@/components/week-hours';
import { TIME_OFF_KIND, formatDateBR, todayISO, type Professional, type TimeOff, type WeekHours } from '@/lib/agenda';
import { friendlyError } from '@/lib/errors';
import { call, requireFb } from '@/lib/firebase';
import { useLiveQuery } from '@/lib/live';
import { useCompany } from '@/lib/session';

const COLORS = ['#D00072', '#76003F', '#F34B9B', '#2457C5', '#178048', '#B45309', '#6B4EFF', '#0E7490'];

function TimeOffForm({ uid, onDone, blockOnly }: { uid: string; onDone: (msg: string) => void; blockOnly: boolean }) {
  const { company } = useCompany();
  const [kind, setKind] = useState<'block' | 'day_off' | 'vacation'>('block');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    try {
      await call('addTimeOff', {
        companyId: company.id, professionalUid: uid, kind,
        startDate: fd.get('startDate'), endDate: fd.get('endDate') || undefined,
        startTime: fd.get('startTime') || undefined, endTime: fd.get('endTime') || undefined, reason: fd.get('reason') || '',
      });
      onDone(`${TIME_OFF_KIND[kind]} registrado.`);
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  }
  const today = todayISO();
  return (
    <form onSubmit={submit} className="bl-stack">
      <div className="bl-tabs" role="group" aria-label="Tipo">
        {(Object.keys(TIME_OFF_KIND) as Array<keyof typeof TIME_OFF_KIND>).filter((k) => !blockOnly || k === 'block').map((k) => (
          <button type="button" key={k} aria-pressed={kind === k} onClick={() => setKind(k)}>{TIME_OFF_KIND[k]}</button>
        ))}
      </div>
      <div className="bl-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))' }}>
        <TextField label={kind === 'block' ? 'Data' : 'De'} name="startDate" type="date" defaultValue={today} min={today} />
        {kind !== 'block' && <TextField label="Até" name="endDate" type="date" defaultValue={today} min={today} />}
        {kind === 'block' && <TextField label="Das" name="startTime" type="time" step={300} defaultValue="12:00" />}
        {kind === 'block' && <TextField label="Até" name="endTime" type="time" step={300} defaultValue="13:00" />}
      </div>
      <TextField label="Motivo" name="reason" optional maxLength={200} placeholder={kind === 'block' ? 'Ex.: curso, consulta médica' : ''} />
      {error && <Alert tone="danger">{error}</Alert>}
      <p className="bl-hint" style={{ margin: 0 }}>Se houver atendimentos no período, o lançamento é recusado — reagende-os antes.</p>
      <div className="bl-row" style={{ justifyContent: 'flex-end' }}>
        <Button type="button" variant="ghost" onClick={() => onDone('')}>Cancelar</Button>
        <Button type="submit" loading={busy}>Registrar</Button>
      </div>
    </form>
  );
}

export default function ProfessionalPage() {
  const uid = useSearchParams().get('uid') ?? '';
  const { company, can, member } = useCompany();
  const db = requireFb().db;
  const canManage = can('team.manage');
  const canSeeTimeOff = canManage || can('agenda.view_all') || member.uid === uid;
  const [pro, setPro] = useState<Professional | null | undefined>(undefined);
  const [hours, setHours] = useState<WeekHours>({});
  const [form, setForm] = useState({ specialties: '', color: COLORS[0]!, bio: '', acceptsOnline: true, active: true });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [offOpen, setOffOpen] = useState(false);

  useEffect(() => onSnapshot(doc(db, `companies/${company.id}/professionals/${uid}`), (s) => {
    if (!s.exists()) return setPro(null);
    const p = { id: s.id, ...s.data() } as Professional;
    setPro(p);
    setHours(p.workingHours ?? {});
    setForm({ specialties: (p.specialties ?? []).join(', '), color: p.color || COLORS[0]!, bio: p.bio ?? '', acceptsOnline: p.acceptsOnline !== false, active: p.active !== false });
  }, () => setPro(null)), [db, company.id, uid]);

  const offs = useLiveQuery<Omit<TimeOff, 'id'>>(
    () => (canSeeTimeOff ? query(collection(db, `companies/${company.id}/timeOff`), where('professionalUid', '==', uid), orderBy('startAt', 'desc')) : null),
    `off-${company.id}-${uid}-${canSeeTimeOff}`,
  );
  const today = todayISO();
  const upcoming = offs.rows.filter((o) => o.endDate >= today);

  async function save() {
    const problem = weekHoursProblem(hours);
    if (problem) return setMsg({ ok: false, text: problem });
    setBusy(true);
    setMsg(null);
    try {
      await call('saveProfessional', {
        companyId: company.id, uid, workingHours: hours,
        specialties: form.specialties.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 10),
        color: form.color, bio: form.bio, acceptsOnline: form.acceptsOnline, active: form.active,
      });
      setMsg({ ok: true, text: 'Configurações salvas.' });
    } catch (e) {
      setMsg({ ok: false, text: friendlyError(e) });
    } finally {
      setBusy(false);
    }
  }

  if (pro === undefined) return <Card><Skeleton height={160} /></Card>;
  if (pro === null) return <Card><EmptyState icon={<CalendarOff size={26} />} title="Profissional não encontrado" /></Card>;

  return (
    <>
      <Link href={`/app/profissionais?e=${company.id}`} className="bl-row bl-body-sm"><ArrowLeft size={16} aria-hidden /> Profissionais</Link>
      <div className="bl-page-header">
        <div className="bl-row" style={{ flexWrap: 'nowrap' }}>
          <Avatar name={pro.displayName} />
          <h1 className="bl-h1">{pro.displayName}</h1>
        </div>
        <span className="bl-spacer" />
        {!pro.inAgenda && <Badge tone="warning">Não atende na agenda</Badge>}
      </div>
      {msg && <Alert tone={msg.ok ? 'success' : 'danger'}>{msg.text}</Alert>}

      <Card title="Horário de trabalho">
        <p className="bl-hint" style={{ marginTop: 0 }}>Sem nenhum dia marcado, vale o horário de funcionamento da empresa. Com dias marcados, a agenda usa a interseção dos dois.</p>
        <WeekHoursEditor value={hours} onChange={setHours} disabled={!canManage} />
      </Card>

      <Card title="Perfil na agenda">
        <fieldset disabled={!canManage} className="bl-stack" style={{ border: 0, padding: 0, margin: 0 }}>
          <TextField label="Especialidades" name="specialties" value={form.specialties} onChange={(e) => setForm({ ...form, specialties: e.target.value })} optional hint="Separe por vírgulas. Ex.: coloração, mechas" />
          <div className="bl-field">
            <span className="bl-label">Cor na agenda</span>
            <div className="bl-row" role="radiogroup" aria-label="Cor na agenda">
              {COLORS.map((c) => (
                <button key={c} type="button" role="radio" aria-checked={form.color === c} aria-label={c} onClick={() => setForm({ ...form, color: c })}
                  style={{ width: 32, height: 32, borderRadius: '50%', background: c, border: form.color === c ? '3px solid var(--bl-neutral-text)' : '3px solid transparent', cursor: 'pointer' }} />
              ))}
            </div>
          </div>
          <div className="bl-field">
            <label className="bl-label" htmlFor="f-bio">Apresentação <span className="bl-optional">(opcional)</span></label>
            <textarea id="f-bio" className="bl-textarea" rows={2} maxLength={300} value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} />
          </div>
          <label className="bl-check"><input type="checkbox" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} /><span>Disponível na agenda</span></label>
          <label className="bl-check"><input type="checkbox" checked={form.acceptsOnline} onChange={(e) => setForm({ ...form, acceptsOnline: e.target.checked })} /><span>Recebe agendamentos online</span></label>
        </fieldset>
        {canManage && <div className="bl-row" style={{ justifyContent: 'flex-end', marginTop: 16 }}><Button onClick={save} loading={busy}>Salvar</Button></div>}
      </Card>

      {canSeeTimeOff && (
        <Card title="Folgas, férias e bloqueios" action={(canManage || member.uid === uid) && <Button size="sm" icon={<Plus size={16} />} onClick={() => setOffOpen(true)}>Lançar</Button>}>
          {offs.loading ? <Skeleton /> : upcoming.length === 0 ? (
            <p className="bl-muted" style={{ margin: 0 }}>Nada programado.</p>
          ) : (
            upcoming.map((o) => (
              <div key={o.id} className="bl-list-item">
                <Badge tone={o.kind === 'vacation' ? 'brand' : o.kind === 'day_off' ? 'warning' : 'neutral'}>{TIME_OFF_KIND[o.kind]}</Badge>
                <span style={{ flex: 1 }}>
                  {o.kind === 'block'
                    ? `${formatDateBR(o.startDate)} · ${o.startAt.toDate().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' })}–${o.endAt.toDate().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' })}`
                    : o.startDate === o.endDate ? formatDateBR(o.startDate) : `${formatDateBR(o.startDate)} a ${formatDateBR(o.endDate)}`}
                  {o.reason && <div className="bl-caption bl-muted">{o.reason}</div>}
                </span>
                {(canManage || (o.kind === 'block' && member.uid === uid)) && (
                  <ConfirmButton label="Remover" title="Remover lançamento?" description="O período volta a ficar disponível na agenda." confirmLabel="Remover"
                    hidden={{}} action={() => call('removeTimeOff', { companyId: company.id, id: o.id }).then(() => setMsg({ ok: true, text: 'Lançamento removido.' }), (e) => setMsg({ ok: false, text: friendlyError(e) }))} />
                )}
              </div>
            ))
          )}
        </Card>
      )}

      <Modal open={offOpen} onClose={() => setOffOpen(false)} title="Lançar folga, férias ou bloqueio">
        {offOpen && <TimeOffForm uid={uid} blockOnly={!canManage} onDone={(m) => { setOffOpen(false); if (m) setMsg({ ok: true, text: m }); }} />}
      </Modal>
    </>
  );
}
