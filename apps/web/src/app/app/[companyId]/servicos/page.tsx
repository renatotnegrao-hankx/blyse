'use client';
import { useActionState, useMemo, useState } from 'react';
import { Plus, Scissors, Tag } from 'lucide-react';
import { addDoc, collection, doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { Alert, Badge, Button, Card, EmptyState, FormMessage, SelectField, Skeleton, TextField } from '@/components/ui';
import { Modal, SubmitButton } from '@/components/ui/client';
import { formatBRL, formatDuration, parseBRL, type Category, type Professional, type Service } from '@/lib/agenda';
import { friendlyError, initialActionState, type ActionState } from '@/lib/errors';
import { requireFb } from '@/lib/firebase';
import { useLiveQuery } from '@/lib/live';
import { useCompany } from '@/lib/session';

const DURATIONS = [15, 20, 30, 40, 45, 50, 60, 75, 90, 105, 120, 150, 180, 240, 300, 360];
const BUFFERS = [0, 5, 10, 15, 20, 30, 45, 60];

function ServiceForm({ service, categories, professionals, onDone }: { service: Service | null; categories: Category[]; professionals: Professional[]; onDone: (msg: string) => void }) {
  const { company } = useCompany();
  const { db, auth } = requireFb();
  const [state, action] = useActionState(async (_: ActionState, fd: FormData): Promise<ActionState> => {
    const name = String(fd.get('name') ?? '').trim();
    const price = parseBRL(String(fd.get('price') ?? '0'));
    const commissionRaw = String(fd.get('commission') ?? '').trim().replace(',', '.');
    const commission = commissionRaw === '' ? null : Number(commissionRaw);
    const fe: Record<string, string> = {};
    if (name.length < 2) fe.name = 'Informe o nome do serviço.';
    if (price === null) fe.price = 'Preço inválido. Ex.: 80,00';
    if (commission !== null && (!Number.isFinite(commission) || commission < 0 || commission > 100)) fe.commission = 'Use um percentual entre 0 e 100.';
    if (Object.keys(fe).length) return { ok: false, message: 'Revise os campos destacados.', fieldErrors: fe };
    const values = {
      name,
      categoryId: String(fd.get('categoryId') ?? '') || null,
      description: String(fd.get('description') ?? '').trim().slice(0, 500),
      durationMin: Number(fd.get('durationMin')),
      bufferMin: Number(fd.get('bufferMin')),
      priceCents: price!,
      professionalUids: fd.getAll('professionalUids').map(String),
      commissionPct: commission,
      onlineBooking: fd.get('onlineBooking') === 'on',
      active: fd.get('active') === 'on',
      order: service?.order ?? 0,
      updatedAt: serverTimestamp(),
      updatedBy: auth.currentUser!.uid,
    };
    try {
      if (service) await updateDoc(doc(db, `companies/${company.id}/services/${service.id}`), values);
      else await addDoc(collection(db, `companies/${company.id}/services`), { ...values, createdAt: serverTimestamp() });
      onDone(service ? 'Serviço atualizado.' : 'Serviço cadastrado.');
      return { ok: true, message: null };
    } catch (e) {
      return { ok: false, message: friendlyError(e, 'Não foi possível salvar o serviço.') };
    }
  }, initialActionState);
  const fe = state.fieldErrors ?? {};
  const s = service;
  const enabled = new Set(s?.professionalUids ?? []);

  return (
    <form action={action} className="bl-stack" noValidate>
      <TextField label="Nome do serviço" name="name" defaultValue={s?.name ?? ''} error={fe.name} maxLength={80} />
      <div className="bl-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))' }}>
        <SelectField label="Categoria" name="categoryId" defaultValue={s?.categoryId ?? ''} options={[{ value: '', label: 'Sem categoria' }, ...categories.map((c) => ({ value: c.id, label: c.name }))]} />
        <TextField label="Preço (R$)" name="price" inputMode="decimal" defaultValue={s ? (s.priceCents / 100).toFixed(2).replace('.', ',') : ''} placeholder="0,00" error={fe.price} />
        <SelectField label="Duração" name="durationMin" defaultValue={String(s?.durationMin ?? 60)} options={DURATIONS.map((d) => ({ value: String(d), label: formatDuration(d) }))} />
        <SelectField label="Intervalo após" name="bufferMin" defaultValue={String(s?.bufferMin ?? 0)} options={BUFFERS.map((d) => ({ value: String(d), label: d ? formatDuration(d) : 'Sem intervalo' }))} hint="Limpeza/preparo antes do próximo cliente." />
        <TextField label="Comissão (%)" name="commission" inputMode="decimal" defaultValue={s?.commissionPct ?? ''} optional error={fe.commission} hint="Usada no fechamento (Fase 3)." />
      </div>
      <div className="bl-field">
        <label className="bl-label" htmlFor="f-description">Descrição <span className="bl-optional">(opcional)</span></label>
        <textarea id="f-description" name="description" className="bl-textarea" rows={2} maxLength={500} defaultValue={s?.description ?? ''} />
      </div>
      <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
        <legend className="bl-label" style={{ marginBottom: 8 }}>Profissionais habilitados</legend>
        {professionals.length === 0 ? (
          <p className="bl-hint" style={{ margin: 0 }}>Nenhum profissional na agenda ainda. Marque "Atende clientes na agenda" em Usuários e permissões.</p>
        ) : (
          <>
            <div className="bl-chips">
              {professionals.map((p) => (
                <label key={p.uid}><input type="checkbox" name="professionalUids" value={p.uid} defaultChecked={enabled.has(p.uid)} />{p.displayName}</label>
              ))}
            </div>
            <span className="bl-hint">Nenhum marcado = todos os profissionais realizam.</span>
          </>
        )}
      </fieldset>
      <label className="bl-check"><input type="checkbox" name="onlineBooking" defaultChecked={s?.onlineBooking ?? true} /><span>Disponível no agendamento online</span></label>
      <label className="bl-check"><input type="checkbox" name="active" defaultChecked={s?.active ?? true} /><span>Serviço ativo</span></label>
      <FormMessage state={state} />
      <div className="bl-row" style={{ justifyContent: 'flex-end' }}>
        <Button type="button" variant="ghost" onClick={() => onDone('')}>Cancelar</Button>
        <SubmitButton>{s ? 'Salvar' : 'Cadastrar serviço'}</SubmitButton>
      </div>
    </form>
  );
}

function CategoriesModal({ categories, onClose }: { categories: Category[]; onClose: () => void }) {
  const { company } = useCompany();
  const { db, auth } = requireFb();
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const stamp = () => ({ updatedAt: serverTimestamp(), updatedBy: auth.currentUser!.uid });

  async function add() {
    if (name.trim().length < 2) return setError('Informe o nome da categoria.');
    setBusy(true);
    try {
      await addDoc(collection(db, `companies/${company.id}/serviceCategories`), { name: name.trim().slice(0, 60), order: categories.length, active: true, createdAt: serverTimestamp(), ...stamp() });
      setName('');
      setError(null);
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal open onClose={onClose} title="Categorias de serviço">
      <div className="bl-row" style={{ flexWrap: 'nowrap', alignItems: 'flex-end' }}>
        <div style={{ flex: 1 }}><TextField label="Nova categoria" name="cat" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="Ex.: Cabelo, Unhas, Estética" /></div>
        <Button onClick={add} loading={busy}>Adicionar</Button>
      </div>
      {error && <Alert tone="danger">{error}</Alert>}
      <div>
        {categories.map((c) => (
          <div key={c.id} className="bl-list-item">
            <Tag size={16} aria-hidden /> <span style={{ flex: 1 }}>{c.name}</span>
            {!c.active && <Badge>Inativa</Badge>}
            <Button size="sm" variant="ghost" onClick={() => updateDoc(doc(db, `companies/${company.id}/serviceCategories/${c.id}`), { active: !c.active, ...stamp() }).catch((e) => setError(friendlyError(e)))}>
              {c.active ? 'Desativar' : 'Reativar'}
            </Button>
          </div>
        ))}
        {!categories.length && <p className="bl-muted" style={{ margin: 0 }}>Nenhuma categoria ainda.</p>}
      </div>
    </Modal>
  );
}

export default function ServicesPage() {
  const { company, can } = useCompany();
  const canManage = can('services.manage');
  const db = requireFb().db;
  const services = useLiveQuery<Omit<Service, 'id'>>(() => collection(db, `companies/${company.id}/services`), `svc-${company.id}`);
  const categories = useLiveQuery<Omit<Category, 'id'>>(() => collection(db, `companies/${company.id}/serviceCategories`), `cat-${company.id}`);
  const pros = useLiveQuery<Omit<Professional, 'id'>>(() => collection(db, `companies/${company.id}/professionals`), `pros-${company.id}`);
  const [editing, setEditing] = useState<Service | 'new' | null>(null);
  const [catsOpen, setCatsOpen] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [filter, setFilter] = useState<'active' | 'all'>('active');
  const [q, setQ] = useState('');

  const cats = [...categories.rows].sort((a, b) => a.order - b.order);
  const proList = pros.rows.filter((p) => p.inAgenda).sort((a, b) => a.displayName.localeCompare(b.displayName, 'pt-BR'));
  const proName = new Map(proList.map((p) => [p.uid, p.displayName]));
  const groups = useMemo(() => {
    const list = services.rows
      .filter((s) => (filter === 'all' || s.active) && s.name.toLowerCase().includes(q.trim().toLowerCase()))
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
    const byCat = new Map<string, Service[]>();
    for (const s of list) byCat.set(s.categoryId ?? '', [...(byCat.get(s.categoryId ?? '') ?? []), s]);
    return [...cats.map((c) => ({ id: c.id, name: c.name })), { id: '', name: 'Sem categoria' }]
      .map((c) => ({ ...c, items: byCat.get(c.id) ?? [] }))
      .filter((g) => g.items.length);
  }, [services.rows, cats, filter, q]);

  return (
    <>
      <div className="bl-page-header">
        <div className="bl-stack-sm">
          <h1 className="bl-h1">Serviços</h1>
          <span className="bl-muted">Preços, duração e quem realiza cada serviço.</span>
        </div>
        <span className="bl-spacer" />
        {canManage && (
          <div className="bl-row">
            <Button variant="secondary" icon={<Tag size={18} />} onClick={() => setCatsOpen(true)}>Categorias</Button>
            <Button icon={<Plus size={18} />} onClick={() => { setMsg(null); setEditing('new'); }}>Novo serviço</Button>
          </div>
        )}
      </div>
      {msg && <Alert tone="success">{msg}</Alert>}
      {services.error ? <Alert tone="danger">Não foi possível carregar os serviços.</Alert> : null}

      <div className="bl-toolbar">
        <input className="bl-input" style={{ maxWidth: 320 }} placeholder="Buscar serviço" aria-label="Buscar serviço" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="bl-tabs" role="group" aria-label="Filtro">
          <button aria-pressed={filter === 'active'} onClick={() => setFilter('active')}>Ativos</button>
          <button aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>Todos</button>
        </div>
      </div>

      {services.loading ? (
        <Card><div className="bl-stack-sm"><Skeleton /><Skeleton /><Skeleton /></div></Card>
      ) : groups.length === 0 ? (
        <Card>
          <EmptyState icon={<Scissors size={26} />} title={services.rows.length ? 'Nenhum serviço encontrado' : 'Nenhum serviço cadastrado'}
            description={services.rows.length ? 'Ajuste a busca ou o filtro.' : 'Cadastre os serviços que você oferece para começar a usar a agenda.'}
            action={canManage && !services.rows.length ? <Button icon={<Plus size={18} />} onClick={() => setEditing('new')}>Cadastrar serviço</Button> : undefined} />
        </Card>
      ) : (
        groups.map((g) => (
          <Card key={g.id || 'none'} title={g.name} flat>
            <div className="bl-table-wrap" style={{ border: 0 }}>
              <table className="bl-table">
                <thead><tr><th>Serviço</th><th>Duração</th><th>Preço</th><th>Profissionais</th><th>Status</th>{canManage && <th><span className="sr-only">Ações</span></th>}</tr></thead>
                <tbody>
                  {g.items.map((s) => (
                    <tr key={s.id}>
                      <td><strong>{s.name}</strong>{s.description && <div className="bl-caption bl-muted">{s.description}</div>}</td>
                      <td style={{ whiteSpace: 'nowrap' }}>{formatDuration(s.durationMin)}{s.bufferMin ? <span className="bl-caption bl-muted"> + {s.bufferMin} min</span> : null}</td>
                      <td style={{ whiteSpace: 'nowrap' }}>{formatBRL(s.priceCents)}</td>
                      <td className="bl-body-sm">{s.professionalUids.length ? s.professionalUids.map((u) => proName.get(u) ?? '—').join(', ') : <span className="bl-muted">Todos</span>}</td>
                      <td>
                        <div className="bl-row" style={{ gap: 4 }}>
                          {s.active ? <Badge tone="success">Ativo</Badge> : <Badge>Inativo</Badge>}
                          {s.onlineBooking && s.active && <Badge tone="brand">Online</Badge>}
                        </div>
                      </td>
                      {canManage && <td style={{ textAlign: 'right' }}><Button size="sm" variant="secondary" onClick={() => { setMsg(null); setEditing(s); }}>Editar</Button></td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        ))
      )}

      <Modal open={editing !== null} onClose={() => setEditing(null)} title={editing && editing !== 'new' ? `Editar ${editing.name}` : 'Novo serviço'} wide>
        {editing !== null && (
          <ServiceForm
            service={editing === 'new' ? null : editing}
            categories={cats.filter((c) => c.active)}
            professionals={proList}
            onDone={(m) => { setEditing(null); setMsg(m || null); }}
          />
        )}
      </Modal>
      {catsOpen && <CategoriesModal categories={cats} onClose={() => setCatsOpen(false)} />}
    </>
  );
}
