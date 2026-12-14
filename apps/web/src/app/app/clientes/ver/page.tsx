'use client';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ArrowLeft, CalendarPlus, MessageCircle, Pencil, UserX } from 'lucide-react';
import { collection, doc, limit, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import { Alert, Avatar, Badge, Button, Card, EmptyState, Skeleton } from '@/components/ui';
import { Modal } from '@/components/ui/client';
import { ClientForm } from '@/components/client-form';
import { STATUS, formatBRL, formatDateBR, formatPhone, hhmm, whatsappLink, type Appointment, type Client } from '@/lib/agenda';
import { requireFb } from '@/lib/firebase';
import { useLiveQuery } from '@/lib/live';
import { useCompany, useSession } from '@/lib/session';

export default function ClientPage() {
  const id = useSearchParams().get('id') ?? '';
  const { company, can } = useCompany();
  const { user } = useSession();
  const db = requireFb().db;
  const [client, setClient] = useState<Client | null | undefined>(undefined);
  const [editing, setEditing] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => onSnapshot(doc(db, `companies/${company.id}/clients/${id}`),
    (s) => setClient(s.exists() ? ({ id: s.id, ...s.data() } as Client) : null), () => setClient(null)), [db, company.id, id]);

  const seeAll = can('agenda.view_all');
  const seeOwn = !seeAll && can('agenda.view_own');
  const history = useLiveQuery<Omit<Appointment, 'id'>>(() => {
    const base = collection(db, `companies/${company.id}/appointments`);
    if (seeAll) return query(base, where('clientId', '==', id), orderBy('startAt', 'desc'), limit(50));
    if (seeOwn) return query(base, where('clientId', '==', id), where('professionalUid', '==', user!.uid), orderBy('startAt', 'desc'), limit(50));
    return null;
  }, `hist-${company.id}-${id}-${seeAll}-${seeOwn}`);

  if (client === undefined) return <Card><Skeleton height={140} /></Card>;
  if (client === null) return <Card><EmptyState icon={<UserX size={26} />} title="Cliente não encontrado" description="O cadastro não existe ou você não tem acesso a ele." /></Card>;

  const wa = whatsappLink(client.phone);
  const done = history.rows.filter((a) => a.status === 'completed');
  const spent = done.reduce((s, a) => s + a.priceCents, 0);
  const noShows = history.rows.filter((a) => a.status === 'no_show').length;
  const upcoming = history.rows.filter((a) => ['scheduled', 'confirmed'].includes(a.status)).sort((a, b) => a.startAt.toMillis() - b.startAt.toMillis());

  return (
    <>
      <Link href={`/app/clientes?e=${company.id}`} className="bl-row bl-body-sm"><ArrowLeft size={16} aria-hidden /> Clientes</Link>
      <div className="bl-page-header">
        <div className="bl-row" style={{ flexWrap: 'nowrap' }}>
          <Avatar name={client.name} />
          <div>
            <h1 className="bl-h1">{client.name}</h1>
            <span className="bl-muted">{formatPhone(client.phone) || 'Sem celular'}{client.email ? ` · ${client.email}` : ''}</span>
          </div>
        </div>
        <span className="bl-spacer" />
        <div className="bl-row">
          {wa && <a className="bl-btn bl-btn--secondary" href={wa} target="_blank" rel="noopener noreferrer"><MessageCircle size={18} aria-hidden /> WhatsApp</a>}
          {(can('agenda.manage') || can('agenda.manage_own')) && client.active && (
            <Link className="bl-btn bl-btn--primary" href={`/app/agenda?e=${company.id}&novo=1&cliente=${client.id}`}><CalendarPlus size={18} aria-hidden /> Agendar</Link>
          )}
        </div>
      </div>
      {msg && <Alert tone="success">{msg}</Alert>}
      {!client.active && <Alert tone="warning">Cliente inativo.</Alert>}

      <div className="bl-grid">
        <Card><div className="bl-stat-label">Visitas concluídas</div><div className="bl-stat-value">{client.visitsCount ?? 0}</div></Card>
        <Card><div className="bl-stat-label">Última visita</div><div className="bl-stat-value" style={{ fontSize: 20 }}>{client.lastVisitAt ? client.lastVisitAt.toDate().toLocaleDateString('pt-BR') : '—'}</div></Card>
        {seeAll && <Card><div className="bl-stat-label">Valor em serviços (últimos 50)</div><div className="bl-stat-value" style={{ fontSize: 20 }}>{formatBRL(spent)}</div></Card>}
        {seeAll && <Card><div className="bl-stat-label">Faltas</div><div className="bl-stat-value">{noShows}</div></Card>}
      </div>

      <Card title="Dados e preferências" action={can('clients.manage') && <Button size="sm" variant="secondary" icon={<Pencil size={16} />} onClick={() => { setMsg(null); setEditing(true); }}>Editar</Button>}>
        <dl className="bl-grid" style={{ margin: 0, gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))' }}>
          <div><dt className="bl-stat-label">Aniversário</dt><dd style={{ margin: 0 }}>{client.birthDate ? formatDateBR(client.birthDate, { day: '2-digit', month: 'long' }) : '—'}</dd></div>
          <div><dt className="bl-stat-label">Origem</dt><dd style={{ margin: 0 }}>{client.source === 'online' ? 'Agendamento online' : 'Cadastro da equipe'}</dd></div>
          <div><dt className="bl-stat-label">Etiquetas</dt><dd style={{ margin: 0 }}>{client.tags?.length ? client.tags.map((t) => <Badge key={t} tone="brand">{t}</Badge>) : '—'}</dd></div>
        </dl>
        {(client.preferences || client.notes) && (
          <div className="bl-stack-sm" style={{ marginTop: 16 }}>
            {client.preferences && <div><div className="bl-stat-label">Preferências</div><p style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{client.preferences}</p></div>}
            {client.notes && <div><div className="bl-stat-label">Observações</div><p style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{client.notes}</p></div>}
          </div>
        )}
      </Card>

      {upcoming.length > 0 && (
        <Card title="Próximos atendimentos" flat>
          {upcoming.map((a) => (
            <div key={a.id} className="bl-list-item">
              <strong style={{ minWidth: 120 }}>{formatDateBR(a.date)} {hhmm(a.startMin)}</strong>
              <span style={{ flex: 1 }}>{a.services.map((s) => s.name).join(' + ')} <span className="bl-muted">· {a.professionalName}</span></span>
              <Badge tone={STATUS[a.status].tone}>{STATUS[a.status].label}</Badge>
            </div>
          ))}
        </Card>
      )}

      <Card title="Histórico de atendimentos" flat>
        {history.loading ? <Skeleton /> : history.rows.length === 0 ? (
          <p className="bl-muted" style={{ margin: 0 }}>{seeAll || seeOwn ? 'Nenhum atendimento ainda.' : 'Você não tem acesso ao histórico da agenda.'}</p>
        ) : (
          <div className="bl-table-wrap" style={{ border: 0 }}>
            <table className="bl-table">
              <thead><tr><th>Data</th><th>Serviços</th><th>Profissional</th><th>Valor</th><th>Situação</th></tr></thead>
              <tbody>
                {history.rows.map((a) => (
                  <tr key={a.id}>
                    <td style={{ whiteSpace: 'nowrap' }}>{formatDateBR(a.date)} {hhmm(a.startMin)}</td>
                    <td>{a.services.map((s) => s.name).join(' + ')}</td>
                    <td>{a.professionalName}</td>
                    <td>{formatBRL(a.priceCents)}</td>
                    <td><Badge tone={STATUS[a.status].tone}>{STATUS[a.status].label}</Badge>{a.status === 'cancelled' && a.cancelReason && <div className="bl-caption bl-muted">{a.cancelReason}</div>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal open={editing} onClose={() => setEditing(false)} title={`Editar ${client.name}`} wide>
        {editing && <ClientForm companyId={company.id} client={client} onCancel={() => setEditing(false)} onSaved={() => { setEditing(false); setMsg('Cadastro atualizado.'); }} />}
      </Modal>
    </>
  );
}
