'use client';
import { useState } from 'react';
import { CalendarPlus, ListTodo, Plus } from 'lucide-react';
import { addDoc, collection, doc, orderBy, query, serverTimestamp, updateDoc, where } from 'firebase/firestore';
import { Alert, Badge, Button, Card, EmptyState, SelectField, Skeleton, TextField } from '@/components/ui';
import { Modal } from '@/components/ui/client';
import { formatDateBR, formatPhone, type Professional, type Service, type WaitItem } from '@/lib/agenda';
import { friendlyError } from '@/lib/errors';
import { requireFb } from '@/lib/firebase';
import { useLiveQuery } from '@/lib/live';
import { useCompany } from '@/lib/session';
import { onlyDigits } from '@/lib/validation';

const PERIOD: Record<string, string> = { morning: 'Manhã', afternoon: 'Tarde', evening: 'Noite', any: 'Qualquer horário' };

export function Waitlist({ services, professionals, onSchedule }: {
  services: Service[]; professionals: Professional[];
  onSchedule: (item: WaitItem) => void;
}) {
  const { company, can } = useCompany();
  const { db, auth } = requireFb();
  const manage = can('agenda.manage');
  const list = useLiveQuery<Omit<WaitItem, 'id'>>(
    () => query(collection(db, `companies/${company.id}/waitlist`), where('status', '==', 'open'), orderBy('createdAt', 'desc')), `wait-${company.id}`);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const svcName = new Map(services.map((s) => [s.id, s.name]));
  const proName = new Map(professionals.map((p) => [p.uid, p.displayName]));
  const stamp = () => ({ updatedAt: serverTimestamp(), updatedBy: auth.currentUser!.uid });

  async function add(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const name = String(fd.get('name') ?? '').trim();
    if (name.length < 2) return setError('Informe o nome do cliente.');
    try {
      await addDoc(collection(db, `companies/${company.id}/waitlist`), {
        clientId: null, clientName: name, clientPhone: onlyDigits(String(fd.get('phone') ?? '')) || null,
        serviceId: String(fd.get('serviceId') ?? '') || null, professionalUid: String(fd.get('professionalUid') ?? '') || null,
        preferredDate: String(fd.get('preferredDate') ?? '') || null, preferredPeriod: String(fd.get('preferredPeriod') ?? 'any'),
        notes: String(fd.get('notes') ?? '').slice(0, 500), status: 'open', createdAt: serverTimestamp(), ...stamp(),
      });
      setAdding(false);
      setError(null);
    } catch (err) {
      setError(friendlyError(err));
    }
  }

  return (
    <Card title="Lista de espera" action={manage && <Button size="sm" icon={<Plus size={16} />} onClick={() => setAdding(true)}>Adicionar</Button>}>
      <p className="bl-hint" style={{ marginTop: 0 }}>Clientes aguardando um horário. Quando abrir uma vaga, use “Agendar”.</p>
      {list.loading ? <Skeleton /> : list.rows.length === 0 ? (
        <EmptyState icon={<ListTodo size={26} />} title="Ninguém na lista de espera" />
      ) : list.rows.map((w) => (
        <div key={w.id} className="bl-list-item">
          <span style={{ flex: 1 }}>
            <strong>{w.clientName}</strong> <span className="bl-muted bl-body-sm">{formatPhone(w.clientPhone)}</span>
            <div className="bl-caption bl-muted">
              {[w.serviceId && svcName.get(w.serviceId), w.professionalUid && proName.get(w.professionalUid), w.preferredDate && `a partir de ${formatDateBR(w.preferredDate)}`, w.preferredPeriod && PERIOD[w.preferredPeriod]].filter(Boolean).join(' · ') || 'Sem preferência'}
              {w.notes && ` · ${w.notes}`}
            </div>
          </span>
          <Badge tone="warning">Aguardando</Badge>
          {manage && (
            <>
              <Button size="sm" variant="secondary" icon={<CalendarPlus size={16} />} onClick={() => onSchedule(w)}>Agendar</Button>
              <Button size="sm" variant="ghost" onClick={() => updateDoc(doc(db, `companies/${company.id}/waitlist/${w.id}`), { status: 'cancelled', ...stamp() }).catch((e) => setError(friendlyError(e)))}>Remover</Button>
            </>
          )}
        </div>
      ))}
      {error && !adding && <Alert tone="danger">{error}</Alert>}

      <Modal open={adding} onClose={() => setAdding(false)} title="Adicionar à lista de espera">
        {adding && (
          <form onSubmit={add} className="bl-stack">
            <div className="bl-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))' }}>
              <TextField label="Nome do cliente" name="name" maxLength={120} />
              <TextField label="Celular" name="phone" type="tel" optional />
              <SelectField label="Serviço" name="serviceId" options={[{ value: '', label: 'Qualquer' }, ...services.filter((s) => s.active).map((s) => ({ value: s.id, label: s.name }))]} />
              <SelectField label="Profissional" name="professionalUid" options={[{ value: '', label: 'Qualquer' }, ...professionals.map((p) => ({ value: p.uid, label: p.displayName }))]} />
              <TextField label="A partir de" name="preferredDate" type="date" optional />
              <SelectField label="Período" name="preferredPeriod" options={Object.entries(PERIOD).map(([value, label]) => ({ value, label }))} defaultValue="any" />
            </div>
            <TextField label="Observações" name="notes" optional maxLength={500} />
            {error && <Alert tone="danger">{error}</Alert>}
            <div className="bl-row" style={{ justifyContent: 'flex-end' }}>
              <Button type="button" variant="ghost" onClick={() => setAdding(false)}>Cancelar</Button>
              <Button type="submit">Adicionar</Button>
            </div>
          </form>
        )}
      </Modal>
    </Card>
  );
}

/** Marca o item como agendado depois que o atendimento é criado. */
export async function markWaitScheduled(companyId: string, id: string) {
  const { db, auth } = requireFb();
  await updateDoc(doc(db, `companies/${companyId}/waitlist/${id}`), { status: 'scheduled', updatedAt: serverTimestamp(), updatedBy: auth.currentUser!.uid });
}
