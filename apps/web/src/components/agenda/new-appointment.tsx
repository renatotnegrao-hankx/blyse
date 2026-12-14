'use client';
import { useEffect, useMemo, useState } from 'react';
import { Search, UserPlus } from 'lucide-react';
import { collection, doc, endAt, getDoc, getDocs, limit, orderBy, query, startAt, where } from 'firebase/firestore';
import { Alert, Avatar, Button, SelectField, Skeleton, TextField } from '@/components/ui';
import { ClientForm } from '@/components/client-form';
import { formatBRL, formatDuration, formatPhone, todayISO, type Client, type Professional, type Service } from '@/lib/agenda';
import { friendlyError } from '@/lib/errors';
import { call, requireFb } from '@/lib/firebase';
import { useCompany, useSession } from '@/lib/session';

export type NewAppointmentInitial = { date?: string; time?: string; professionalUid?: string; clientId?: string; serviceId?: string; waitlistId?: string };

/** Busca de cliente (nome ou celular) + cadastro rápido. */
function ClientPicker({ value, onChange }: { value: Pick<Client, 'id' | 'name' | 'phone'> | null; onChange: (c: Pick<Client, 'id' | 'name' | 'phone'> | null) => void }) {
  const { company, can } = useCompany();
  const { user } = useSession();
  const [q, setQ] = useState('');
  const [results, setResults] = useState<Client[] | null>(null);
  const [creating, setCreating] = useState(false);
  const db = requireFb().db;

  useEffect(() => {
    const term = q.trim().toLowerCase();
    if (term.length < 2) return setResults(null);
    const t = setTimeout(async () => {
      const base = collection(db, `companies/${company.id}/clients`);
      const digits = q.replace(/\D/g, '');
      try {
        let snap;
        if (!can('clients.view')) snap = await getDocs(query(base, where('professionalUids', 'array-contains', user!.uid), orderBy('nameLower'), limit(200)));
        else if (digits.length >= 8) snap = await getDocs(query(base, where('phone', '==', digits), limit(5)));
        else snap = await getDocs(query(base, orderBy('nameLower'), startAt(term), endAt(`${term}`), limit(8)));
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Client).filter((c) => c.active && (can('clients.view') || c.nameLower.includes(term)));
        setResults(list.slice(0, 8));
      } catch {
        setResults([]);
      }
    }, 250);
    return () => clearTimeout(t);
  }, [q, db, company.id, can, user]);

  if (value) {
    return (
      <div className="bl-row" style={{ flexWrap: 'nowrap', padding: 10, border: '1px solid var(--bl-neutral-border)', borderRadius: 12 }}>
        <Avatar name={value.name} />
        <span style={{ flex: 1 }}><strong>{value.name}</strong><div className="bl-caption bl-muted">{formatPhone(value.phone)}</div></span>
        <Button type="button" size="sm" variant="ghost" onClick={() => onChange(null)}>Trocar</Button>
      </div>
    );
  }
  if (creating) {
    return (
      <div style={{ padding: 12, border: '1px solid var(--bl-neutral-border)', borderRadius: 12 }}>
        <ClientForm companyId={company.id} compact onCancel={() => setCreating(false)} onSaved={(id, name) => { setCreating(false); onChange({ id, name, phone: null }); }} />
      </div>
    );
  }
  return (
    <div className="bl-stack-sm">
      <div className="bl-row" style={{ flexWrap: 'nowrap' }}>
        <div style={{ position: 'relative', flex: 1 }}>
          <Search size={16} aria-hidden style={{ position: 'absolute', left: 12, top: 14, color: 'var(--bl-neutral-gray)' }} />
          <input className="bl-input" style={{ paddingLeft: 36 }} placeholder="Buscar cliente por nome ou celular" aria-label="Buscar cliente" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
        </div>
        {can('clients.manage') && <Button type="button" variant="secondary" icon={<UserPlus size={16} />} onClick={() => setCreating(true)}>Novo</Button>}
      </div>
      {results && (
        <div className="bl-pick" role="listbox" aria-label="Clientes encontrados">
          {results.length === 0 ? <p className="bl-muted bl-body-sm" style={{ margin: 12 }}>Nenhum cliente encontrado.</p> : results.map((c) => (
            <button type="button" role="option" aria-selected={false} key={c.id} onClick={() => onChange(c)}>
              <Avatar name={c.name} /><span><strong>{c.name}</strong><div className="bl-caption bl-muted">{formatPhone(c.phone)}</div></span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function NewAppointment({ initial, services, professionals, onDone }: {
  initial: NewAppointmentInitial; services: Service[]; professionals: Professional[]; onDone: (msg: string | null) => void;
}) {
  const { company, can, member } = useCompany();
  const db = requireFb().db;
  const manageAll = can('agenda.manage');
  const bookable = professionals.filter((p) => p.inAgenda && p.active !== false && (manageAll || p.uid === member.uid));
  const [client, setClient] = useState<Pick<Client, 'id' | 'name' | 'phone'> | null>(null);
  const [serviceIds, setServiceIds] = useState<string[]>(initial.serviceId ? [initial.serviceId] : []);
  const [proUid, setProUid] = useState(initial.professionalUid && bookable.some((p) => p.uid === initial.professionalUid) ? initial.professionalUid : bookable[0]?.uid ?? '');
  const [date, setDate] = useState(initial.date ?? todayISO());
  const [time, setTime] = useState(initial.time ?? '');
  const [squeeze, setSqueeze] = useState(false);
  const [freq, setFreq] = useState<'' | 'weekly' | 'biweekly' | 'monthly'>('');
  const [count, setCount] = useState(4);
  const [notes, setNotes] = useState('');
  const [slots, setSlots] = useState<string[] | null>(null);
  const [slotsError, setSlotsError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!initial.clientId) return;
    getDoc(doc(db, `companies/${company.id}/clients/${initial.clientId}`)).then((s) => {
      if (s.exists()) setClient({ id: s.id, name: s.get('name'), phone: s.get('phone') ?? null });
    }, () => undefined);
  }, [initial.clientId, db, company.id]);

  const activeServices = services.filter((s) => s.active);
  const chosen = serviceIds.map((id) => activeServices.find((s) => s.id === id)).filter(Boolean) as Service[];
  const canDo = (p: Professional) => chosen.every((s) => !s.professionalUids.length || s.professionalUids.includes(p.uid));
  const eligible = bookable.filter(canDo);
  const totalMin = chosen.reduce((a, s) => a + s.durationMin, 0);
  const totalPrice = chosen.reduce((a, s) => a + s.priceCents, 0);

  useEffect(() => {
    if (proUid && !eligible.some((p) => p.uid === proUid)) setProUid(eligible[0]?.uid ?? '');
  }, [eligible, proUid]);

  const slotKey = useMemo(() => `${proUid}|${serviceIds.join(',')}|${date}`, [proUid, serviceIds, date]);
  useEffect(() => {
    setSlots(null);
    setSlotsError(null);
    if (!proUid || !serviceIds.length || !date) return;
    let alive = true;
    call<{ slots: string[] }>('getAvailability', { companyId: company.id, professionalUid: proUid, serviceIds, date, stepMin: 15 })
      .then((r) => { if (alive) setSlots(r.slots); }, (e) => { if (alive) setSlotsError(friendlyError(e)); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slotKey, company.id]);

  async function submit() {
    setError(null);
    if (!client) return setError('Escolha o cliente.');
    if (!serviceIds.length) return setError('Escolha ao menos um serviço.');
    if (!proUid) return setError('Escolha o profissional.');
    if (!/^\d{2}:\d{2}$/.test(time)) return setError('Escolha o horário.');
    setBusy(true);
    try {
      const r = await call<{ ids: string[] }>('createAppointment', {
        companyId: company.id, clientId: client.id, professionalUid: proUid, serviceIds, date, time, notes, squeeze,
        recurrence: freq ? { freq, count } : null,
      });
      onDone(r.ids.length > 1 ? `${r.ids.length} atendimentos agendados para ${client.name}.` : `Atendimento agendado para ${client.name}.`);
    } catch (e) {
      setError(friendlyError(e, 'Não foi possível agendar.'));
    } finally {
      setBusy(false);
    }
  }

  if (!bookable.length) {
    return <Alert tone="warning">Nenhum profissional disponível para agendar. Marque quem atende em Usuários e permissões.</Alert>;
  }
  return (
    <div className="bl-stack">
      <div className="bl-field"><span className="bl-label">Cliente</span><ClientPicker value={client} onChange={setClient} /></div>

      <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
        <legend className="bl-label" style={{ marginBottom: 8 }}>Serviços</legend>
        {activeServices.length === 0 ? <Alert tone="warning">Cadastre serviços antes de agendar.</Alert> : (
          <div className="bl-chips">
            {activeServices.map((s) => (
              <label key={s.id}>
                <input type="checkbox" checked={serviceIds.includes(s.id)} onChange={(e) => setServiceIds(e.target.checked ? [...serviceIds, s.id] : serviceIds.filter((x) => x !== s.id))} />
                {s.name} <span className="bl-caption bl-muted">{formatDuration(s.durationMin)}</span>
              </label>
            ))}
          </div>
        )}
        {chosen.length > 0 && <span className="bl-hint">Total: {formatDuration(totalMin)} · {formatBRL(totalPrice)}</span>}
      </fieldset>

      <div className="bl-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))' }}>
        <SelectField label="Profissional" name="pro" value={proUid} onChange={(e) => setProUid(e.target.value)}
          options={eligible.length ? eligible.map((p) => ({ value: p.uid, label: p.displayName })) : [{ value: '', label: 'Ninguém realiza todos os serviços escolhidos' }]} />
        <TextField label="Data" name="date" type="date" value={date} onChange={(e) => { setDate(e.target.value); setTime(''); }} />
      </div>

      <div className="bl-field">
        <span className="bl-label">Horário</span>
        {squeeze ? (
          <TextField label="Horário do encaixe" name="time" type="time" step={300} value={time} onChange={(e) => setTime(e.target.value)} hint="Encaixe permite marcar fora do horário de trabalho, mas nunca sobre outro atendimento." />
        ) : !serviceIds.length || !proUid ? (
          <span className="bl-hint">Escolha serviço e profissional para ver os horários livres.</span>
        ) : slotsError ? <Alert tone="danger">{slotsError}</Alert> : slots === null ? <Skeleton height={40} /> : slots.length === 0 ? (
          <span className="bl-hint">Nenhum horário livre neste dia. Tente outra data, outro profissional ou um encaixe.</span>
        ) : (
          <div className="bl-slots" role="group" aria-label="Horários livres">
            {slots.map((t) => <button type="button" key={t} aria-pressed={time === t} onClick={() => setTime(t)}>{t}</button>)}
          </div>
        )}
        <label className="bl-check"><input type="checkbox" checked={squeeze} onChange={(e) => { setSqueeze(e.target.checked); setTime(''); }} /><span>Encaixe (horário manual)</span></label>
      </div>

      <div className="bl-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))' }}>
        <SelectField label="Repetir" name="freq" value={freq} onChange={(e) => setFreq(e.target.value as typeof freq)}
          options={[{ value: '', label: 'Não repetir' }, { value: 'weekly', label: 'Toda semana' }, { value: 'biweekly', label: 'A cada 2 semanas' }, { value: 'monthly', label: 'Todo mês' }]} />
        {freq && <SelectField label="Quantas vezes" name="count" value={String(count)} onChange={(e) => setCount(Number(e.target.value))} options={[2, 3, 4, 5, 6, 8, 10, 12].map((n) => ({ value: String(n), label: `${n} vezes` }))} />}
      </div>

      <div className="bl-field">
        <label className="bl-label" htmlFor="f-notes-appt">Observações <span className="bl-optional">(opcional)</span></label>
        <textarea id="f-notes-appt" className="bl-textarea" rows={2} maxLength={500} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </div>

      {error && <Alert tone="danger">{error}</Alert>}
      <div className="bl-row" style={{ justifyContent: 'flex-end' }}>
        <Button type="button" variant="ghost" onClick={() => onDone(null)}>Cancelar</Button>
        <Button type="button" loading={busy} onClick={submit}>Agendar</Button>
      </div>
    </div>
  );
}
