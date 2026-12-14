'use client';
import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, CalendarCheck, Clock, MapPin } from 'lucide-react';
import { Alert, Button, Card, Logo, Skeleton, TextField } from '@/components/ui';
import { addDaysISO, formatBRL, formatDateBR, formatDuration, todayISO, weekdayISO, WEEKDAYS_SHORT } from '@/lib/agenda';
import { friendlyError } from '@/lib/errors';
import { call, fb } from '@/lib/firebase';
import { isValidEmail, onlyDigits } from '@/lib/validation';

type Info = {
  tradeName: string; phone: string | null; maxDaysAhead: number; cancellationNotice: string;
  units: Array<{ name: string; city: string | null; street: string | null; number: string | null }>;
  services: Array<{ id: string; name: string; durationMin: number; priceCents: number; description: string; professionalUids: string[] }>;
  professionals: Array<{ uid: string; name: string }>;
};
type Slot = { time: string; professionalUid: string };
type Step = 'service' | 'professional' | 'time' | 'details' | 'done';

function PublicBooking() {
  const slug = useSearchParams().get('s') ?? '';
  const [info, setInfo] = useState<Info | null | undefined>(undefined);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [step, setStep] = useState<Step>('service');
  const [serviceId, setServiceId] = useState('');
  const [proUid, setProUid] = useState(''); // '' = qualquer profissional
  const [date, setDate] = useState(todayISO());
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [slot, setSlot] = useState<Slot | null>(null);
  const [form, setForm] = useState({ name: '', phone: '', email: '', notes: '', consent: false });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!fb()) { setInfo(null); setLoadError('Agendamento indisponível no momento.'); return; }
    call<Info>('publicCompany', { slug }).then(setInfo, (e) => { setInfo(null); setLoadError(friendlyError(e, 'Página de agendamento não encontrada.')); });
  }, [slug]);

  const service = info?.services.find((s) => s.id === serviceId);
  const pros = useMemo(() => (info && service ? info.professionals.filter((p) => service.professionalUids.includes(p.uid)) : []), [info, service]);
  const days = useMemo(() => (info ? Array.from({ length: Math.min(info.maxDaysAhead + 1, 60) }, (_, i) => addDaysISO(todayISO(), i)) : []), [info]);

  useEffect(() => {
    if (step !== 'time' || !serviceId) return;
    setSlots(null);
    setSlot(null);
    let alive = true;
    call<{ slots: Slot[] }>('publicAvailability', { slug, serviceId, professionalUid: proUid || null, date })
      .then((r) => { if (alive) setSlots(r.slots); }, (e) => { if (alive) { setSlots([]); setError(friendlyError(e)); } });
    return () => { alive = false; };
  }, [step, slug, serviceId, proUid, date]);

  async function book() {
    setError(null);
    const phone = onlyDigits(form.phone);
    if (form.name.trim().length < 3) return setError('Informe seu nome completo.');
    if (phone.length < 10 || phone.length > 11) return setError('Informe seu celular com DDD.');
    if (form.email && !isValidEmail(form.email)) return setError('E-mail inválido.');
    if (!form.consent) return setError('Para agendar, autorize o uso dos seus dados por este estabelecimento.');
    setBusy(true);
    try {
      await call('publicBook', { slug, serviceId, professionalUid: slot!.professionalUid, date, time: slot!.time, name: form.name.trim(), phone, email: form.email.trim(), notes: form.notes, consent: true });
      setStep('done');
    } catch (e) {
      setError(friendlyError(e, 'Não foi possível concluir o agendamento.'));
      if ((e as { details?: { code?: string } }).details?.code === 'BLY_CONFLICT') setStep('time');
    } finally {
      setBusy(false);
    }
  }

  const back = () => setStep(step === 'details' ? 'time' : step === 'time' ? (pros.length > 1 ? 'professional' : 'service') : 'service');
  const proName = (uid: string) => info?.professionals.find((p) => p.uid === uid)?.name ?? '';

  return (
    <main style={{ minHeight: '100dvh', background: 'var(--bl-neutral-bg)', padding: '24px 16px 48px' }}>
      <div style={{ maxWidth: 560, margin: '0 auto' }} className="bl-stack">
        {info === undefined ? (
          <Card><Skeleton height={28} width="60%" /><div style={{ height: 12 }} /><Skeleton height={120} /></Card>
        ) : info === null ? (
          <Card><h1 className="bl-h2">Agendamento indisponível</h1><Alert tone="warning">{loadError}</Alert></Card>
        ) : (
          <>
            <header className="bl-stack-sm" style={{ textAlign: 'center' }}>
              <h1 className="bl-h1">{info.tradeName}</h1>
              {info.units[0] && (info.units[0].street || info.units[0].city) && (
                <span className="bl-muted bl-body-sm"><MapPin size={14} aria-hidden /> {[info.units[0].street && `${info.units[0].street}${info.units[0].number ? `, ${info.units[0].number}` : ''}`, info.units[0].city].filter(Boolean).join(' · ')}</span>
              )}
            </header>

            {step !== 'service' && step !== 'done' && (
              <button type="button" className="bl-btn bl-btn--ghost bl-btn--sm" style={{ alignSelf: 'flex-start' }} onClick={back}><ArrowLeft size={16} aria-hidden /> Voltar</button>
            )}

            {step === 'service' && (
              <Card title="Escolha o serviço">
                {info.services.length === 0 ? <p className="bl-muted" style={{ margin: 0 }}>Nenhum serviço disponível para agendamento online.</p> : (
                  <div className="bl-stack-sm">
                    {info.services.map((s) => (
                      <button key={s.id} type="button" className="bl-company" style={{ textAlign: 'left', cursor: 'pointer', font: 'inherit', width: '100%' }}
                        onClick={() => { setServiceId(s.id); setError(null); const ps = info.professionals.filter((p) => s.professionalUids.includes(p.uid)); setProUid(ps.length === 1 ? ps[0]!.uid : ''); setStep(ps.length > 1 ? 'professional' : 'time'); }}>
                        <span style={{ flex: 1 }}>
                          <strong>{s.name}</strong>
                          <div className="bl-caption bl-muted"><Clock size={12} aria-hidden /> {formatDuration(s.durationMin)}{s.description ? ` · ${s.description}` : ''}</div>
                        </span>
                        <strong>{formatBRL(s.priceCents)}</strong>
                      </button>
                    ))}
                  </div>
                )}
              </Card>
            )}

            {step === 'professional' && service && (
              <Card title="Com quem?">
                <div className="bl-stack-sm">
                  <button type="button" className="bl-company" style={{ cursor: 'pointer', font: 'inherit', width: '100%' }} onClick={() => { setProUid(''); setStep('time'); }}><strong>Qualquer profissional</strong></button>
                  {pros.map((p) => (
                    <button key={p.uid} type="button" className="bl-company" style={{ cursor: 'pointer', font: 'inherit', width: '100%' }} onClick={() => { setProUid(p.uid); setStep('time'); }}>
                      <span className="bl-avatar" aria-hidden>{p.name.slice(0, 1)}</span><strong>{p.name}</strong>
                    </button>
                  ))}
                </div>
              </Card>
            )}

            {step === 'time' && service && (
              <Card title="Escolha dia e horário">
                <div className="bl-row" style={{ flexWrap: 'nowrap', overflowX: 'auto', paddingBottom: 8 }} role="group" aria-label="Dias">
                  {days.map((d) => (
                    <button key={d} type="button" onClick={() => setDate(d)} aria-pressed={d === date}
                      style={{ minWidth: 60, padding: '8px 6px', borderRadius: 12, border: '1px solid var(--bl-neutral-border-strong)', background: d === date ? 'var(--bl-brand-magenta)' : '#fff', color: d === date ? '#fff' : 'inherit', font: 'inherit', cursor: 'pointer' }}>
                      <div className="bl-caption">{WEEKDAYS_SHORT[weekdayISO(d)]}</div>
                      <strong>{d.slice(8)}/{d.slice(5, 7)}</strong>
                    </button>
                  ))}
                </div>
                <div style={{ marginTop: 12 }}>
                  {slots === null ? <Skeleton height={44} /> : slots.length === 0 ? (
                    <p className="bl-muted" style={{ margin: 0 }}>Sem horários livres neste dia. Tente outra data.</p>
                  ) : (
                    <div className="bl-slots" role="group" aria-label="Horários">
                      {slots.map((s) => <button key={s.time} type="button" aria-pressed={slot?.time === s.time} onClick={() => setSlot(s)}>{s.time}</button>)}
                    </div>
                  )}
                </div>
                {error && <div style={{ marginTop: 12 }}><Alert tone="danger">{error}</Alert></div>}
                <div className="bl-row" style={{ justifyContent: 'flex-end', marginTop: 16 }}>
                  <Button disabled={!slot} onClick={() => { setError(null); setStep('details'); }}>Continuar</Button>
                </div>
              </Card>
            )}

            {step === 'details' && service && slot && (
              <Card title="Seus dados">
                <div className="bl-stack">
                  <Alert tone="info">
                    <strong>{service.name}</strong> · {formatDateBR(date, { weekday: 'long', day: '2-digit', month: 'long' })} às {slot.time}
                    {proName(slot.professionalUid) && ` com ${proName(slot.professionalUid)}`} · {formatBRL(service.priceCents)}
                  </Alert>
                  <TextField label="Nome completo" name="name" autoComplete="name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
                  <TextField label="Celular (WhatsApp)" name="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="(11) 99999-0000" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
                  <TextField label="E-mail" name="email" type="email" optional autoComplete="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
                  <TextField label="Observação" name="notes" optional maxLength={300} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
                  <label className="bl-check">
                    <input type="checkbox" checked={form.consent} onChange={(e) => setForm({ ...form, consent: e.target.checked })} />
                    <span>Autorizo {info.tradeName} a usar meu nome e contato para gerenciar este agendamento e enviar lembretes.</span>
                  </label>
                  {info.cancellationNotice && <p className="bl-hint" style={{ margin: 0 }}>{info.cancellationNotice}</p>}
                  {error && <Alert tone="danger">{error}</Alert>}
                  <Button block loading={busy} onClick={book}>Confirmar agendamento</Button>
                </div>
              </Card>
            )}

            {step === 'done' && service && slot && (
              <Card>
                <div className="bl-empty">
                  <div className="bl-empty-icon" style={{ background: 'var(--bl-feedback-success-bg)', color: 'var(--bl-feedback-success)' }}><CalendarCheck size={26} aria-hidden /></div>
                  <h2 className="bl-h2">Agendamento confirmado!</h2>
                  <p style={{ margin: 0 }}>{service.name} · {formatDateBR(date, { weekday: 'long', day: '2-digit', month: 'long' })} às {slot.time}</p>
                  {info.phone && <p className="bl-muted" style={{ margin: 0 }}>Precisa remarcar? Fale com {info.tradeName}: {info.phone}</p>}
                  <Button variant="secondary" onClick={() => { setStep('service'); setSlot(null); setServiceId(''); }}>Fazer outro agendamento</Button>
                </div>
              </Card>
            )}
          </>
        )}
        <footer style={{ textAlign: 'center', marginTop: 24 }} className="bl-caption bl-muted">Agendamento por <Logo size={14} /></footer>
      </div>
    </main>
  );
}

export default function PublicBookingPage() {
  return <Suspense><PublicBooking /></Suspense>;
}
