'use client';
import Link from 'next/link';
import { useState } from 'react';
import { Cake, ChevronRight, Plus, Users } from 'lucide-react';
import { Timestamp, collection, endAt, limit, orderBy, query, startAt, where, type Query } from 'firebase/firestore';
import { Alert, Avatar, Badge, Button, Card, EmptyState, Skeleton } from '@/components/ui';
import { Modal } from '@/components/ui/client';
import { ClientForm } from '@/components/client-form';
import { formatPhone, todayISO, type Client } from '@/lib/agenda';
import { requireFb } from '@/lib/firebase';
import { useLiveQuery } from '@/lib/live';
import { useCompany, useSession } from '@/lib/session';

type Filter = 'all' | 'birthdays' | 'inactive';
const PAGE = 50;

export default function ClientsPage() {
  const { company, can } = useCompany();
  const { user } = useSession();
  const db = requireFb().db;
  const all = can('clients.view');
  const own = !all && can('clients.view_own');
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [max, setMax] = useState(PAGE);
  const [creating, setCreating] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const term = q.trim().toLowerCase();
  const digits = q.replace(/\D/g, '');
  const month = todayISO().slice(5, 7);
  const key = `${company.id}-${filter}-${term}-${max}-${all}-${own}`;

  const clients = useLiveQuery<Omit<Client, 'id'>>(() => {
    if (!all && !own) return null;
    const base = collection(db, `companies/${company.id}/clients`);
    if (own) {
      // profissional: somente clientes que já atendeu
      return query(base, where('professionalUids', 'array-contains', user!.uid), orderBy('nameLower'), limit(max));
    }
    let qy: Query;
    if (filter === 'birthdays') qy = query(base, where('birthMMDD', '>=', `${month}01`), where('birthMMDD', '<=', `${month}31`), orderBy('birthMMDD'), limit(max));
    else if (filter === 'inactive') qy = query(base, where('lastVisitAt', '<', Timestamp.fromMillis(Date.now() - 60 * 86_400_000)), orderBy('lastVisitAt'), limit(max));
    else if (digits.length >= 8 && digits.length === q.replace(/[\s()-]/g, '').length) qy = query(base, where('phone', '==', digits), limit(5));
    else if (term) qy = query(base, orderBy('nameLower'), startAt(term), endAt(`${term}`), limit(max));
    else qy = query(base, orderBy('nameLower'), limit(max));
    return qy;
  }, key);

  const rows = own && term ? clients.rows.filter((c) => c.nameLower.includes(term)) : clients.rows;

  if (!all && !own) {
    return <Card><EmptyState icon={<Users size={26} />} title="Sem acesso aos clientes" description="Peça a quem administra a empresa para liberar." /></Card>;
  }
  return (
    <>
      <div className="bl-page-header">
        <div className="bl-stack-sm">
          <h1 className="bl-h1">Clientes</h1>
          <span className="bl-muted">{own ? 'Clientes que você já atendeu.' : 'Cadastro, histórico e relacionamento.'}</span>
        </div>
        <span className="bl-spacer" />
        {can('clients.manage') && <Button icon={<Plus size={18} />} onClick={() => { setMsg(null); setCreating(true); }}>Novo cliente</Button>}
      </div>
      {msg && <Alert tone="success">{msg}</Alert>}
      {clients.error ? <Alert tone="danger">Não foi possível carregar os clientes.</Alert> : null}

      <div className="bl-toolbar">
        <input className="bl-input" style={{ maxWidth: 340 }} placeholder="Buscar por nome ou celular" aria-label="Buscar cliente" value={q}
          onChange={(e) => { setQ(e.target.value); setFilter('all'); setMax(PAGE); }} />
        {all && (
          <div className="bl-tabs" role="group" aria-label="Filtro">
            <button aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>Todos</button>
            <button aria-pressed={filter === 'birthdays'} onClick={() => { setFilter('birthdays'); setQ(''); }}>Aniversariantes do mês</button>
            <button aria-pressed={filter === 'inactive'} onClick={() => { setFilter('inactive'); setQ(''); }}>Sem visita há 60+ dias</button>
          </div>
        )}
      </div>

      <Card flat>
        {clients.loading && !rows.length ? (
          <div className="bl-stack-sm"><Skeleton height={44} /><Skeleton height={44} /><Skeleton height={44} /></div>
        ) : rows.length === 0 ? (
          <EmptyState icon={<Users size={26} />}
            title={term || filter !== 'all' ? 'Nenhum cliente encontrado' : 'Nenhum cliente ainda'}
            description={term ? 'Tente outro nome ou o celular completo com DDD.' : filter === 'birthdays' ? 'Ninguém faz aniversário neste mês (ou a data não foi cadastrada).' : filter === 'inactive' ? 'Todos os clientes vieram nos últimos 60 dias.' : 'Os clientes aparecem aqui ao serem cadastrados ou agendarem online.'} />
        ) : (
          <>
            {rows.map((c) => (
              <Link key={c.id} href={`/app/clientes/ver?e=${company.id}&id=${c.id}`} className="bl-list-item" style={{ color: 'inherit', textDecoration: 'none' }}>
                <Avatar name={c.name} />
                <span style={{ flex: 1, minWidth: 0 }}>
                  <strong>{c.name}</strong>
                  <div className="bl-caption bl-muted">
                    {formatPhone(c.phone) || 'Sem celular'} · {c.visitsCount ? `${c.visitsCount} visita${c.visitsCount > 1 ? 's' : ''}` : 'Sem visitas'}
                    {c.lastVisitAt && ` · última em ${c.lastVisitAt.toDate().toLocaleDateString('pt-BR')}`}
                  </div>
                </span>
                {filter === 'birthdays' && c.birthDate && <Badge tone="brand"><Cake size={12} aria-hidden /> {c.birthDate.slice(8, 10)}/{c.birthDate.slice(5, 7)}</Badge>}
                {c.source === 'online' && <Badge>Online</Badge>}
                {!c.active && <Badge>Inativo</Badge>}
                <ChevronRight size={18} aria-hidden />
              </Link>
            ))}
            {clients.rows.length >= max && (
              <div className="bl-row" style={{ justifyContent: 'center', paddingTop: 12 }}>
                <Button variant="secondary" onClick={() => setMax((m) => m + PAGE)}>Carregar mais</Button>
              </div>
            )}
          </>
        )}
      </Card>

      <Modal open={creating} onClose={() => setCreating(false)} title="Novo cliente" wide>
        {creating && <ClientForm companyId={company.id} onCancel={() => setCreating(false)} onSaved={(_, name) => { setCreating(false); setMsg(`${name} cadastrado(a).`); }} />}
      </Modal>
    </>
  );
}
