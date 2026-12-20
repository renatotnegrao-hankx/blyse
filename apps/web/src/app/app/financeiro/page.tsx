'use client';
import Link from 'next/link';
import { useState } from 'react';
import { Download, Undo2, Wallet } from 'lucide-react';
import { collection, orderBy, query, where } from 'firebase/firestore';
import { Alert, Badge, Button, Card, EmptyState, Skeleton, TextField } from '@/components/ui';
import { Modal } from '@/components/ui/client';
import { formatBRL, formatDateBR, todayISO } from '@/lib/agenda';
import { friendlyError } from '@/lib/errors';
import {
  METHOD_LABEL, categoryLabel, downloadCSV, firstOfMonth, lastOfMonth, sum, toCSV, type FinanceEntry, type Sale,
} from '@/lib/finance';
import { call, requireFb } from '@/lib/firebase';
import { useLiveQuery } from '@/lib/live';
import { useCompany } from '@/lib/session';

export default function FinancePage() {
  const { company, can } = useCompany();
  const db = requireFb().db;
  const base = `companies/${company.id}`;
  const [month, setMonth] = useState(todayISO().slice(0, 7));
  const from = firstOfMonth(`${month}-01`);
  const to = lastOfMonth(`${month}-01`);
  const [tab, setTab] = useState<'extrato' | 'vendas'>('extrato');
  const ok = can('finance.view');

  const paid = useLiveQuery<Omit<FinanceEntry, 'id'>>(
    () => (ok ? query(collection(db, `${base}/transactions`), where('status', '==', 'paid'), where('paidDate', '>=', from), where('paidDate', '<=', to), orderBy('paidDate', 'desc')) : null),
    `paid-${company.id}-${month}`);
  const pending = useLiveQuery<Omit<FinanceEntry, 'id'>>(
    () => (ok ? query(collection(db, `${base}/transactions`), where('status', '==', 'pending'), orderBy('dueDate')) : null), `pend-${company.id}`);
  const sales = useLiveQuery<Omit<Sale, 'id'>>(
    () => (ok ? query(collection(db, `${base}/sales`), where('date', '>=', from), where('date', '<=', to), orderBy('date', 'desc')) : null),
    `sales-${company.id}-${month}`);

  const income = sum(paid.rows.filter((r) => r.kind === 'income'), (r) => r.amountCents);
  const expense = sum(paid.rows.filter((r) => r.kind === 'expense'), (r) => r.amountCents);
  const toReceive = sum(pending.rows.filter((r) => r.kind === 'income'), (r) => r.amountCents);
  const toPay = sum(pending.rows.filter((r) => r.kind === 'expense'), (r) => r.amountCents);

  const [refund, setRefund] = useState<{ sale: Sale; reason: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  function exportExtrato() {
    downloadCSV(`extrato-${month}.csv`, toCSV(
      ['Data', 'Tipo', 'Categoria', 'Descrição', 'Forma', 'Valor (R$)'],
      paid.rows.map((r) => [r.paidDate ?? '', r.kind === 'income' ? 'Receita' : 'Despesa', categoryLabel(r.kind, r.category), r.description, METHOD_LABEL[r.method ?? ''] ?? '', r.kind === 'income' ? r.amountCents : -r.amountCents]),
    ));
  }
  async function doRefund() {
    if (!refund) return;
    setBusy(true);
    setError(null);
    try {
      await call('refund', { companyId: company.id, saleId: refund.sale.id, reason: refund.reason });
      setMsg('Venda estornada. O valor saiu do caixa e as comissões foram ajustadas.');
      setRefund(null);
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusy(false);
    }
  }

  if (!ok) return <Alert tone="warning">Você não tem acesso ao financeiro.</Alert>;
  const loadErr = paid.error || pending.error || sales.error;

  return (
    <>
      <div className="bl-page-header">
        <div className="bl-stack-sm">
          <h1 className="bl-h1">Financeiro</h1>
          <span className="bl-muted">Entradas e saídas pagas no mês (regime de caixa), contas em aberto e vendas.</span>
        </div>
        <div style={{ width: 180 }}><TextField label="Mês" name="month" type="month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} /></div>
      </div>
      {msg && <Alert tone="success">{msg}</Alert>}
      {loadErr ? <Alert tone="danger">Não foi possível carregar os dados financeiros.</Alert> : null}

      <div className="bl-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))' }}>
        <Card><div className="bl-stat-label">Entradas no mês</div><div className="bl-stat-value" style={{ color: 'var(--bl-feedback-success)' }}>{paid.loading ? '–' : formatBRL(income)}</div></Card>
        <Card><div className="bl-stat-label">Saídas no mês</div><div className="bl-stat-value" style={{ color: 'var(--bl-feedback-danger)' }}>{paid.loading ? '–' : formatBRL(expense)}</div></Card>
        <Card><div className="bl-stat-label">Saldo do mês</div><div className="bl-stat-value">{paid.loading ? '–' : formatBRL(income - expense)}</div></Card>
        <Card><div className="bl-stat-label">Em aberto</div><div style={{ marginTop: 6 }}>A receber <strong>{formatBRL(toReceive)}</strong><br />A pagar <strong>{formatBRL(toPay)}</strong></div>
          <Link href={`/app/contas?e=${company.id}`} className="bl-caption">Ver contas</Link></Card>
      </div>

      <div className="bl-row">
        <div className="bl-tabs" role="group" aria-label="Visão">
          <button type="button" aria-pressed={tab === 'extrato'} onClick={() => setTab('extrato')}>Extrato</button>
          <button type="button" aria-pressed={tab === 'vendas'} onClick={() => setTab('vendas')}>Vendas</button>
        </div>
        <span className="bl-spacer" />
        {tab === 'extrato' && paid.rows.length > 0 && <Button size="sm" variant="secondary" icon={<Download size={16} />} onClick={exportExtrato}>Exportar CSV</Button>}
      </div>

      {tab === 'extrato' ? (
        <Card flat>
          {paid.loading ? <Skeleton height={80} /> : paid.rows.length === 0 ? (
            <EmptyState icon={<Wallet size={26} />} title="Nenhuma movimentação paga neste mês" description="Recebimentos de atendimentos e contas baixadas aparecem aqui." />
          ) : (
            <div className="bl-table-wrap"><table className="bl-table">
              <thead><tr><th>Data</th><th>Descrição</th><th>Categoria</th><th>Forma</th><th style={{ textAlign: 'right' }}>Valor</th></tr></thead>
              <tbody>{paid.rows.map((r) => (
                <tr key={r.id}>
                  <td>{r.paidDate ? formatDateBR(r.paidDate) : ''}</td>
                  <td>{r.description}{r.counterpart && r.counterpart !== r.description && <div className="bl-caption bl-muted">{r.counterpart}</div>}</td>
                  <td>{categoryLabel(r.kind, r.category)}</td>
                  <td>{METHOD_LABEL[r.method ?? ''] ?? '–'}</td>
                  <td style={{ textAlign: 'right', fontWeight: 700, color: r.kind === 'expense' ? 'var(--bl-feedback-danger)' : 'var(--bl-feedback-success)' }}>
                    {r.kind === 'expense' ? '−' : '+'}{formatBRL(r.amountCents)}
                  </td>
                </tr>
              ))}</tbody>
            </table></div>
          )}
        </Card>
      ) : (
        <Card flat>
          {sales.loading ? <Skeleton height={80} /> : sales.rows.length === 0 ? (
            <EmptyState icon={<Wallet size={26} />} title="Nenhuma venda neste mês" description="Use o botão Receber no atendimento, na Agenda." />
          ) : (
            <div className="bl-table-wrap"><table className="bl-table">
              <thead><tr><th>Data</th><th>Cliente / profissional</th><th>Serviços</th><th>Pagamento</th><th style={{ textAlign: 'right' }}>Total</th>{can('finance.manage') && <th />}</tr></thead>
              <tbody>{sales.rows.map((s) => (
                <tr key={s.id} style={s.status === 'refunded' ? { opacity: 0.65 } : undefined}>
                  <td>{formatDateBR(s.date)}</td>
                  <td><strong>{s.clientName}</strong><div className="bl-caption bl-muted">{s.professionalName}</div></td>
                  <td>{s.items.map((i) => i.name).join(' + ')}{s.discountCents > 0 && <div className="bl-caption bl-muted">Desconto {formatBRL(s.discountCents)}</div>}</td>
                  <td>{s.payments.map((p) => `${METHOD_LABEL[p.method]} ${formatBRL(p.amountCents)}`).join(' · ') || 'Cortesia'}</td>
                  <td style={{ textAlign: 'right', fontWeight: 700 }}>{formatBRL(s.totalCents)}
                    {s.status === 'refunded' && <div><Badge tone="danger">Estornada</Badge></div>}</td>
                  {can('finance.manage') && (
                    <td style={{ textAlign: 'right' }}>
                      {s.status === 'paid' && <Button size="sm" variant="ghost" icon={<Undo2 size={16} />} onClick={() => { setError(null); setRefund({ sale: { ...s }, reason: '' }); }}>Estornar</Button>}
                    </td>
                  )}
                </tr>
              ))}</tbody>
            </table></div>
          )}
        </Card>
      )}

      <Modal open={refund !== null} onClose={() => setRefund(null)} title="Estornar venda">
        {refund && (
          <div className="bl-stack">
            <p style={{ margin: 0 }}><strong>{refund.sale.clientName}</strong> — {formatBRL(refund.sale.totalCents)} em {formatDateBR(refund.sale.date)}</p>
            <Alert tone="warning">A devolução é registrada no caixa aberto (forma de pagamento original). Comissões em aberto são canceladas; comissões já fechadas geram um ajuste negativo no próximo fechamento.</Alert>
            <TextField label="Motivo do estorno" name="reason" maxLength={300} value={refund.reason} onChange={(e) => setRefund({ ...refund, reason: e.target.value })} />
            {error && <Alert tone="danger">{error}</Alert>}
            <div className="bl-row" style={{ justifyContent: 'flex-end' }}>
              <Button variant="ghost" onClick={() => setRefund(null)}>Voltar</Button>
              <Button variant="danger" loading={busy} onClick={doRefund}>Confirmar estorno</Button>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}
