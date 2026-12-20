'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { CalendarClock, Check, CheckCheck, HandCoins, MessageCircle, UserX, X } from 'lucide-react';
import { CheckoutPanel } from '@/components/finance/checkout';
import { Alert, Badge, Button, SelectField, Skeleton, TextField } from '@/components/ui';
import { STATUS, formatBRL, formatDateBR, formatDuration, formatPhone, hhmm, whatsappLink, type Appointment, type AppointmentStatus, type Professional } from '@/lib/agenda';
import { friendlyError } from '@/lib/errors';
import { call } from '@/lib/firebase';
import { useCompany } from '@/lib/session';

type Mode = 'view' | 'cancel' | 'reschedule' | 'checkout';

export function AppointmentDetails({ appt, professionals, onDone }: { appt: Appointment; professionals: Professional[]; onDone: (msg: string | null) => void }) {
  const { company, can, member } = useCompany();
  const manage = can('agenda.manage') || (appt.professionalUid === member.uid && can('agenda.manage_own'));
  const [mode, setMode] = useState<Mode>('view');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState(appt.notes ?? '');
  // reagendamento
  const [date, setDate] = useState(appt.date);
  const [proUid, setProUid] = useState(appt.professionalUid);
  const [time, setTime] = useState('');
  const [squeeze, setSqueeze] = useState(false);
  const [slots, setSlots] = useState<string[] | null>(null);
  const open = ['scheduled', 'confirmed'].includes(appt.status);
  const canReceive = can('payments.receive') && ['scheduled', 'confirmed', 'completed'].includes(appt.status) && appt.paymentStatus !== 'paid';
  const wa = whatsappLink(appt.clientPhone);
  const pros = professionals.filter((p) => p.inAgenda && p.active !== false && (can('agenda.manage') || p.uid === member.uid));

  useEffect(() => {
    if (mode !== 'reschedule' || squeeze) return;
    setSlots(null);
    let alive = true;
    call<{ slots: string[] }>('getAvailability', { companyId: company.id, professionalUid: proUid, serviceIds: appt.serviceIds, date, excludeId: appt.id, stepMin: 15 })
      .then((r) => { if (alive) setSlots(r.slots); }, (e) => { if (alive) { setSlots([]); setError(friendlyError(e)); } });
    return () => { alive = false; };
  }, [mode, date, proUid, squeeze, company.id, appt.id, appt.serviceIds]);

  async function run(label: string, fn: () => Promise<unknown>, msg: string) {
    setBusy(label);
    setError(null);
    try {
      await fn();
      onDone(msg);
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusy(null);
    }
  }
  const status = (to: AppointmentStatus, msg: string, extra: Record<string, unknown> = {}) =>
    run(to, () => call('changeAppointmentStatus', { companyId: company.id, id: appt.id, status: to, ...extra }), msg);

  return (
    <div className="bl-stack">
      <div className="bl-row">
        <Badge tone={STATUS[appt.status].tone}>{STATUS[appt.status].label}</Badge>
        {appt.source === 'online' && <Badge>Agendado online</Badge>}
        {appt.isSqueeze && <Badge tone="warning">Encaixe</Badge>}
        {appt.seriesId && <Badge>Recorrente {appt.seriesIndex ? `· ${appt.seriesIndex}ª` : ''}</Badge>}
        {appt.paymentStatus === 'paid' && <Badge tone="success">Pago {formatBRL(appt.paidCents ?? 0)}</Badge>}
        {appt.paymentStatus === 'refunded' && <Badge tone="danger">Estornado</Badge>}
      </div>
      <dl className="bl-grid" style={{ margin: 0, gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))' }}>
        <div><dt className="bl-stat-label">Quando</dt><dd style={{ margin: 0 }}><strong>{formatDateBR(appt.date, { weekday: 'long', day: '2-digit', month: 'long' })}</strong><br />{hhmm(appt.startMin)}–{hhmm(appt.endMin)} ({formatDuration(appt.durationMin)})</dd></div>
        <div><dt className="bl-stat-label">Cliente</dt><dd style={{ margin: 0 }}>
          {can('clients.view') || can('clients.view_own') ? <Link href={`/app/clientes/ver?e=${company.id}&id=${appt.clientId}`}>{appt.clientName}</Link> : appt.clientName}
          <br /><span className="bl-muted">{formatPhone(appt.clientPhone)}</span></dd></div>
        <div><dt className="bl-stat-label">Profissional</dt><dd style={{ margin: 0 }}>{appt.professionalName}</dd></div>
        <div><dt className="bl-stat-label">Serviços</dt><dd style={{ margin: 0 }}>{appt.services.map((s) => s.name).join(' + ')}<br /><strong>{formatBRL(appt.priceCents)}</strong></dd></div>
      </dl>
      {appt.status === 'cancelled' && appt.cancelReason && <Alert tone="warning">Motivo do cancelamento: {appt.cancelReason}</Alert>}
      {error && <Alert tone="danger">{error}</Alert>}

      {mode === 'view' && (
        <>
          {manage && open ? (
            <div className="bl-field">
              <label className="bl-label" htmlFor="f-appt-notes">Observações</label>
              <textarea id="f-appt-notes" className="bl-textarea" rows={2} maxLength={500} value={notes} onChange={(e) => setNotes(e.target.value)} />
              {notes !== (appt.notes ?? '') && (
                <Button size="sm" variant="secondary" style={{ alignSelf: 'flex-end' }} loading={busy === 'notes'}
                  onClick={() => run('notes', () => call('updateAppointment', { companyId: company.id, id: appt.id, date: appt.date, time: hhmm(appt.startMin), notes, squeeze: appt.isSqueeze }), 'Observações salvas.')}>
                  Salvar observações
                </Button>
              )}
            </div>
          ) : appt.notes ? <p style={{ margin: 0, whiteSpace: 'pre-wrap' }}><span className="bl-stat-label">Observações</span><br />{appt.notes}</p> : null}

          <div className="bl-row">
            {wa && <a className="bl-btn bl-btn--secondary bl-btn--sm" href={wa} target="_blank" rel="noopener noreferrer"><MessageCircle size={16} aria-hidden /> WhatsApp</a>}
            <span className="bl-spacer" />
            {manage && appt.status === 'scheduled' && <Button size="sm" variant="secondary" icon={<Check size={16} />} loading={busy === 'confirmed'} onClick={() => status('confirmed', 'Atendimento confirmado.')}>Confirmar</Button>}
            {manage && open && <Button size="sm" variant={canReceive ? 'secondary' : 'primary'} icon={<CheckCheck size={16} />} loading={busy === 'completed'} onClick={() => status('completed', 'Atendimento concluído.')}>Concluir</Button>}
            {canReceive && <Button size="sm" icon={<HandCoins size={16} />} onClick={() => setMode('checkout')}>Receber</Button>}
          </div>
          {manage && open && (
            <div className="bl-row" style={{ borderTop: '1px solid var(--bl-neutral-border)', paddingTop: 12 }}>
              <Button size="sm" variant="ghost" icon={<CalendarClock size={16} />} onClick={() => setMode('reschedule')}>Reagendar</Button>
              <Button size="sm" variant="ghost" icon={<UserX size={16} />} loading={busy === 'no_show'} onClick={() => status('no_show', 'Falta registrada.')}>Cliente faltou</Button>
              <span className="bl-spacer" />
              <Button size="sm" variant="ghost" icon={<X size={16} />} style={{ color: 'var(--bl-feedback-danger)' }} onClick={() => setMode('cancel')}>Cancelar atendimento</Button>
            </div>
          )}
          {manage && appt.status === 'no_show' && <Button size="sm" variant="secondary" loading={busy === 'scheduled'} onClick={() => status('scheduled', 'Falta desfeita.')}>Desfazer falta</Button>}
        </>
      )}

      {mode === 'checkout' && <CheckoutPanel appt={appt} onBack={() => setMode('view')} onDone={(msg) => onDone(msg)} />}

      {mode === 'cancel' && (
        <div className="bl-stack">
          <TextField label="Motivo do cancelamento" name="reason" optional value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} placeholder="Ex.: cliente pediu para remarcar" />
          <p className="bl-hint" style={{ margin: 0 }}>O registro fica no histórico e o horário é liberado.</p>
          <div className="bl-row" style={{ justifyContent: 'flex-end' }}>
            <Button variant="ghost" onClick={() => setMode('view')}>Voltar</Button>
            <Button variant="danger" loading={busy === 'cancelled'} onClick={() => status('cancelled', 'Atendimento cancelado.', { reason })}>Confirmar cancelamento</Button>
          </div>
        </div>
      )}

      {mode === 'reschedule' && (
        <div className="bl-stack">
          <div className="bl-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))' }}>
            <TextField label="Nova data" name="date" type="date" value={date} onChange={(e) => { setDate(e.target.value); setTime(''); }} />
            <SelectField label="Profissional" name="pro" value={proUid} onChange={(e) => { setProUid(e.target.value); setTime(''); }} options={pros.map((p) => ({ value: p.uid, label: p.displayName }))} />
          </div>
          {squeeze ? (
            <TextField label="Horário do encaixe" name="time" type="time" step={300} value={time} onChange={(e) => setTime(e.target.value)} />
          ) : slots === null ? <Skeleton height={40} /> : slots.length === 0 ? <span className="bl-hint">Nenhum horário livre neste dia.</span> : (
            <div className="bl-slots" role="group" aria-label="Horários livres">
              {slots.map((t) => <button type="button" key={t} aria-pressed={time === t} onClick={() => setTime(t)}>{t}</button>)}
            </div>
          )}
          <label className="bl-check"><input type="checkbox" checked={squeeze} onChange={(e) => { setSqueeze(e.target.checked); setTime(''); }} /><span>Encaixe (horário manual)</span></label>
          <div className="bl-row" style={{ justifyContent: 'flex-end' }}>
            <Button variant="ghost" onClick={() => setMode('view')}>Voltar</Button>
            <Button disabled={!time} loading={busy === 'resched'}
              onClick={() => run('resched', () => call('updateAppointment', { companyId: company.id, id: appt.id, date, time, professionalUid: proUid, squeeze }), `Reagendado para ${formatDateBR(date)} às ${time}.`)}>
              Confirmar novo horário
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
