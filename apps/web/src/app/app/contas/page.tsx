'use client';
import { useState } from 'react';
import { CheckCircle2, Pencil, Plus, Receipt, XCircle } from 'lucide-react';
import { collection, orderBy, query, where } from 'firebase/firestore';
import { Alert, Badge, Button, Card, EmptyState, SelectField, Skeleton, TextField } from '@/components/ui';
import { Modal } from '@/components/ui/client';
import { formatBRL, formatDateBR, parseBRL, todayISO } from '@/lib/agenda';
import { friendlyError } from '@/lib/errors';
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES, METHODS, METHOD_LABEL, categoryLabel, sum, type FinanceEntry, type Method } from '@/lib/finance';
import { call, requireFb } from '@/lib/firebase';
import { useLiveQuery } from '@/lib/live';
import { useCompany } from '@/lib/session';

type Kind = 'expense' | 'income';
type Form = { id: string | null; kind: Kind; category: string; description: string; amount: string; dueDate: string; competenceDate: string; counterpart: string; notes: string };
const blank = (kind: Kind): Form => ({ id: null, kind, category: kind === 'expense' ? 'aluguel' : 'servicos', description: '', amount: '', dueDate: todayISO(), competenceDate: '', counterpart: '', notes: '' });

export default function BillsPage() {
  const { company, can } = useCompany();
  const db = requireFb().db;
  const manage = can('finance.manage');
  const [kind, setKind] = useState<Kind>('expense');
  const list = useLiveQuery<Omit<FinanceEntry, 'id'>>(
    () => (can('finance.view') ? query(collection(db, `companies/${company.id}/transactions`), where('kind', '==', kind), where('status', '==', 'pending'), orderBy('dueDate')) : null),
    `bills-${company.id}-${kind}`);
  const today = todayISO();
  const overdue = list.rows.filter((r) => r.dueDate < today);
  const next7 = list.rows.filter((r) => r.dueDate >= today && r.dueDate <= new Date(Date.parse(`${today}T12:00:00Z`) + 7 * 86_400_000).toISOString().slice(0, 10));

  const [form, setForm] = useState<Form | null>(null);
  const [settle, setSettle] = useState<{ entry: FinanceEntry; method: Method; date: string; viaCash: boolean } | null>(null);
  const [cancel, setCancel] = useState<{ entry: FinanceEntry; reason: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  async function run(fn: () => Promise<unknown>, done: string) {
    setBusy(true);
    setError(null);
    try {
      await fn();
      setMsg(done);
      setForm(null); setSettle(null); setCancel(null);
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusy(false);
    }
  }
  function save() {
    if (!form) return;
    const cents = parseBRL(form.amount);
    if (!cents) { setError('Informe um valor válido. Ex.: 150,00'); return; }
    run(() => call('saveFinanceEntry', {
      companyId: company.id, id: form.id, kind: form.kind, category: form.category, description: form.description, amountCents: cents,
      dueDate: form.dueDate, competenceDate: form.competenceDate || form.dueDate, counterpart: form.counterpart, notes: form.notes,
    }), form.id ? 'Lançamento atualizado.' : 'Lançamento criado.');
  }
  const open = (f: Form) => { setError(null); setForm(f); };
  const cats = form?.kind === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;

  if (!can('finance.view')) return <Alert tone="warning">Você não tem acesso ao financeiro.</Alert>;
  return (
    <>
      <div className="bl-page-header">
        <div className="bl-stack-sm">
          <h1 className="bl-h1">Contas a pagar e receber</h1>
          <span className="bl-muted">Lançamentos em aberto, vencimentos e baixas. Recebimentos de atendimentos entram sozinhos como receita paga.</span>
        </div>
        {manage && <Button icon={<Plus size={18} />} onClick={() => open(blank(kind))}>{kind === 'expense' ? 'Nova conta a pagar' : 'Nova conta a receber'}</Button>}
      </div>
      {msg && <Alert tone="success">{msg}</Alert>}
      <div className="bl-tabs" role="group" aria-label="Tipo">
        <button type="button" aria-pressed={kind === 'expense'} onClick={() => setKind('expense')}>A pagar</button>
        <button type="button" aria-pressed={kind === 'income'} onClick={() => setKind('income')}>A receber</button>
      </div>
      <div className="bl-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))' }}>
        <Card><div className="bl-stat-label">Em aberto</div><div className="bl-stat-value">{formatBRL(sum(list.rows, (r) => r.amountCents))}</div><div className="bl-caption bl-muted">{list.rows.length} lançamento(s)</div></Card>
        <Card><div className="bl-stat-label">Vencidas</div><div className="bl-stat-value" style={{ color: overdue.length ? 'var(--bl-feedback-danger)' : undefined }}>{formatBRL(sum(overdue, (r) => r.amountCents))}</div><div className="bl-caption bl-muted">{overdue.length} lançamento(s)</div></Card>
        <Card><div className="bl-stat-label">Próximos 7 dias</div><div className="bl-stat-value">{formatBRL(sum(next7, (r) => r.amountCents))}</div><div className="bl-caption bl-muted">{next7.length} lançamento(s)</div></Card>
      </div>
      {list.error ? <Alert tone="danger">Não foi possível carregar os lançamentos.</Alert> : null}
      <Card flat>
        {list.loading ? <Skeleton height={80} /> : list.rows.length === 0 ? (
          <EmptyState icon={<Receipt size={26} />} title={kind === 'expense' ? 'Nenhuma conta a pagar em aberto' : 'Nenhuma conta a receber em aberto'}
            description={manage ? 'Cadastre aluguel, fornecedores, impostos e outras contas para acompanhar os vencimentos.' : undefined} />
        ) : (
          <div className="bl-table-wrap"><table className="bl-table">
            <thead><tr><th>Vencimento</th><th>Descrição</th><th>Categoria</th><th style={{ textAlign: 'right' }}>Valor</th>{manage && <th />}</tr></thead>
            <tbody>{list.rows.map((r) => (
              <tr key={r.id}>
                <td>{formatDateBR(r.dueDate)} {r.dueDate < today ? <Badge tone="danger">Vencida</Badge> : r.dueDate === today ? <Badge tone="warning">Hoje</Badge> : null}</td>
                <td><strong>{r.description}</strong>{r.counterpart && <div className="bl-caption bl-muted">{r.counterpart}</div>}</td>
                <td>{categoryLabel(r.kind, r.category)}</td>
                <td style={{ textAlign: 'right', fontWeight: 700 }}>{formatBRL(r.amountCents)}</td>
                {manage && (
                  <td style={{ whiteSpace: 'nowrap', textAlign: 'right' }}>
                    <Button size="sm" icon={<CheckCircle2 size={16} />} onClick={() => { setError(null); setSettle({ entry: r, method: 'pix', date: today, viaCash: false }); }}>{kind === 'expense' ? 'Pagar' : 'Receber'}</Button>{' '}
                    {r.source === 'manual' && <Button size="sm" variant="ghost" aria-label="Editar" icon={<Pencil size={16} />}
                      onClick={() => open({ id: r.id, kind: r.kind, category: r.category, description: r.description, amount: (r.amountCents / 100).toFixed(2).replace('.', ','), dueDate: r.dueDate, competenceDate: r.competenceDate, counterpart: r.counterpart, notes: r.notes })} />}
                    <Button size="sm" variant="ghost" aria-label="Cancelar lançamento" icon={<XCircle size={16} />} onClick={() => { setError(null); setCancel({ entry: r, reason: '' }); }} />
                  </td>
                )}
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </Card>

      <Modal open={form !== null} onClose={() => setForm(null)} title={form?.id ? 'Editar lançamento' : form?.kind === 'income' ? 'Nova conta a receber' : 'Nova conta a pagar'}>
        {form && (
          <div className="bl-stack">
            <TextField label="Descrição" name="description" maxLength={160} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder={form.kind === 'expense' ? 'Ex.: Aluguel de março' : 'Ex.: Aluguel de cadeira'} />
            <div className="bl-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))' }}>
              <TextField label="Valor (R$)" name="amount" inputMode="decimal" placeholder="0,00" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
              <SelectField label="Categoria" name="category" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} options={Object.entries(cats).map(([value, label]) => ({ value, label }))} />
              <TextField label="Vencimento" name="dueDate" type="date" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} />
              <TextField label="Competência" name="competenceDate" type="date" optional hint="Mês a que a conta se refere (DRE). Padrão: vencimento." value={form.competenceDate} onChange={(e) => setForm({ ...form, competenceDate: e.target.value })} />
            </div>
            <TextField label={form.kind === 'expense' ? 'Fornecedor / favorecido' : 'Pagador'} name="counterpart" optional maxLength={120} value={form.counterpart} onChange={(e) => setForm({ ...form, counterpart: e.target.value })} />
            <TextField label="Observações" name="notes" optional maxLength={500} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
            {error && <Alert tone="danger">{error}</Alert>}
            <div className="bl-row" style={{ justifyContent: 'flex-end' }}>
              <Button variant="ghost" onClick={() => setForm(null)}>Voltar</Button>
              <Button loading={busy} onClick={save}>Salvar</Button>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={settle !== null} onClose={() => setSettle(null)} title={settle?.entry.kind === 'income' ? 'Registrar recebimento' : 'Registrar pagamento'}>
        {settle && (
          <div className="bl-stack">
            <p style={{ margin: 0 }}><strong>{settle.entry.description}</strong> — {formatBRL(settle.entry.amountCents)}</p>
            <div className="bl-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))' }}>
              <SelectField label="Forma" name="method" value={settle.method} onChange={(e) => setSettle({ ...settle, method: e.target.value as Method })} options={METHODS.map((m) => ({ value: m, label: METHOD_LABEL[m]! }))} />
              <TextField label="Data do pagamento" name="date" type="date" value={settle.date} onChange={(e) => setSettle({ ...settle, date: e.target.value })} />
            </div>
            {settle.method === 'cash' && (
              <label className="bl-check"><input type="checkbox" checked={settle.viaCash} onChange={(e) => setSettle({ ...settle, viaCash: e.target.checked })} />
                <span>{settle.entry.kind === 'expense' ? 'Tirar o dinheiro do caixa aberto' : 'Colocar o dinheiro no caixa aberto'}</span></label>
            )}
            {error && <Alert tone="danger">{error}</Alert>}
            <div className="bl-row" style={{ justifyContent: 'flex-end' }}>
              <Button variant="ghost" onClick={() => setSettle(null)}>Voltar</Button>
              <Button loading={busy} onClick={() => run(() => call('settleFinanceEntry', { companyId: company.id, id: settle.entry.id, method: settle.method, paidDate: settle.date, viaCash: settle.viaCash }), 'Baixa registrada.')}>Confirmar</Button>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={cancel !== null} onClose={() => setCancel(null)} title="Cancelar lançamento">
        {cancel && (
          <div className="bl-stack">
            <p style={{ margin: 0 }}><strong>{cancel.entry.description}</strong> — {formatBRL(cancel.entry.amountCents)}</p>
            {cancel.entry.source === 'commission' && <Alert tone="info">As comissões deste fechamento voltam a ficar em aberto.</Alert>}
            <TextField label="Motivo" name="reason" maxLength={300} value={cancel.reason} onChange={(e) => setCancel({ ...cancel, reason: e.target.value })} />
            <span className="bl-hint">O lançamento não é apagado: fica no histórico como cancelado.</span>
            {error && <Alert tone="danger">{error}</Alert>}
            <div className="bl-row" style={{ justifyContent: 'flex-end' }}>
              <Button variant="ghost" onClick={() => setCancel(null)}>Voltar</Button>
              <Button variant="danger" loading={busy} onClick={() => run(() => call('cancelFinanceEntry', { companyId: company.id, id: cancel.entry.id, reason: cancel.reason }), 'Lançamento cancelado.')}>Cancelar lançamento</Button>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}
