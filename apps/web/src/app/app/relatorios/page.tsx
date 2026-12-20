'use client';
import { useState } from 'react';
import { BarChart3, Download } from 'lucide-react';
import { collection, query, where } from 'firebase/firestore';
import { Alert, Button, Card, EmptyState, Skeleton, TextField } from '@/components/ui';
import { WEEKDAYS, formatBRL, todayISO, weekdayISO, type Appointment } from '@/lib/agenda';
import {
  EXPENSE_CATEGORIES, INCOME_CATEGORIES, METHOD_LABEL, downloadCSV, firstOfMonth, groupSum, lastOfMonth, pct, sum, toCSV,
  type FinanceEntry, type Sale,
} from '@/lib/finance';
import { requireFb } from '@/lib/firebase';
import { useLiveQuery } from '@/lib/live';
import { useCompany } from '@/lib/session';

/** Barras horizontais simples: rótulo, barra proporcional e valor. */
function Bars({ rows, format, empty = 'Sem dados no período.' }: { rows: [string, number][]; format: (n: number) => string; empty?: string }) {
  const max = Math.max(1, ...rows.map((r) => Math.abs(r[1])));
  if (rows.length === 0) return <span className="bl-muted">{empty}</span>;
  return (
    <div className="bl-stack-sm" role="list">
      {rows.map(([label, v]) => (
        <div key={label} role="listitem" style={{ display: 'grid', gridTemplateColumns: 'minmax(90px, 34%) 1fr auto', gap: 10, alignItems: 'center' }}>
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={label}>{label}</span>
          <span style={{ height: 10, borderRadius: 6, background: 'var(--bl-neutral-bg)' }} aria-hidden>
            <span style={{ display: 'block', height: '100%', width: `${(Math.abs(v) / max) * 100}%`, borderRadius: 6, background: v < 0 ? 'var(--bl-feedback-danger)' : 'var(--bl-brand-magenta)' }} />
          </span>
          <strong style={{ fontVariantNumeric: 'tabular-nums' }}>{format(v)}</strong>
        </div>
      ))}
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return <Card><div className="bl-stat-label">{label}</div><div className="bl-stat-value">{value}</div>{hint && <div className="bl-caption bl-muted">{hint}</div>}</Card>;
}

export default function ReportsPage() {
  const { company, can } = useCompany();
  const db = requireFb().db;
  const base = `companies/${company.id}`;
  const today = todayISO();
  const [from, setFrom] = useState(firstOfMonth(today));
  const [to, setTo] = useState(lastOfMonth(today));
  const valid = from <= to && from.length === 10 && to.length === 10;
  const ops = can('reports.view');
  const fin = can('reports.financial');
  const k = `${company.id}-${from}-${to}`;

  const appts = useLiveQuery<Omit<Appointment, 'id'>>(() => (ops && valid ? query(collection(db, `${base}/appointments`), where('date', '>=', from), where('date', '<=', to)) : null), `ra-${k}`);
  const sales = useLiveQuery<Omit<Sale, 'id'>>(() => (fin && valid ? query(collection(db, `${base}/sales`), where('date', '>=', from), where('date', '<=', to)) : null), `rs-${k}`);
  const entries = useLiveQuery<Omit<FinanceEntry, 'id'>>(() => (fin && valid ? query(collection(db, `${base}/transactions`), where('competenceDate', '>=', from), where('competenceDate', '<=', to)) : null), `rt-${k}`);

  if (!ops && !fin) return <Alert tone="warning">Você não tem acesso aos relatórios.</Alert>;

  // ---- operacional
  const A = appts.rows;
  const done = A.filter((a) => a.status === 'completed');
  const cancelled = A.filter((a) => a.status === 'cancelled');
  const noShow = A.filter((a) => a.status === 'no_show');
  const byProCount = groupSum(A.filter((a) => a.status !== 'cancelled'), (a) => a.professionalName, () => 1);
  const byService = groupSum(A.filter((a) => a.status !== 'cancelled').flatMap((a) => a.services), (s) => s.name, () => 1).slice(0, 10);
  const byWeekday = WEEKDAYS.map((d, i) => [d, A.filter((a) => a.status !== 'cancelled' && weekdayISO(a.date) === i).length] as [string, number]);
  const online = A.filter((a) => a.source === 'online').length;

  // ---- financeiro
  const S = sales.rows.filter((s) => s.status === 'paid');
  const revenue = sum(S, (s) => s.totalCents);
  const discounts = sum(S, (s) => s.discountCents);
  const byDay = groupSum(S, (s) => s.date, (s) => s.totalCents).sort((a, b) => a[0].localeCompare(b[0])).map(([d, v]) => [d.split('-').reverse().slice(0, 2).join('/'), v] as [string, number]);
  const byMethod = groupSum(S.flatMap((s) => s.payments), (p) => METHOD_LABEL[p.method] ?? p.method, (p) => p.amountCents);
  const byProRevenue = groupSum(S, (s) => s.professionalName, (s) => s.totalCents);
  const byServiceRevenue = groupSum(S.flatMap((s) => s.items), (i) => i.name, (i) => i.netCents).slice(0, 10);
  const commissions = sum(S.flatMap((s) => s.items), (i) => i.commissionCents);
  const E = entries.rows.filter((e) => e.status !== 'cancelled');
  const incomeByCat = groupSum(E.filter((e) => e.kind === 'income'), (e) => INCOME_CATEGORIES[e.category] ?? e.category, (e) => e.amountCents);
  const expenseByCat = groupSum(E.filter((e) => e.kind === 'expense'), (e) => EXPENSE_CATEGORIES[e.category] ?? e.category, (e) => e.amountCents);
  const totalIncome = sum(incomeByCat, (r) => r[1]);
  const totalExpense = sum(expenseByCat, (r) => r[1]);

  function exportSales() {
    downloadCSV(`vendas-${from}-a-${to}.csv`, toCSV(
      ['Data', 'Cliente', 'Profissional', 'Serviços', 'Subtotal (R$)', 'Desconto (R$)', 'Total (R$)', 'Pagamento', 'Situação'],
      sales.rows.map((s) => [s.date, s.clientName, s.professionalName, s.items.map((i) => i.name).join(' + '), s.subtotalCents, s.discountCents, s.totalCents,
        s.payments.map((p) => METHOD_LABEL[p.method]).join(' + '), s.status === 'paid' ? 'Paga' : 'Estornada']),
    ));
  }

  const loading = appts.loading || sales.loading || entries.loading;
  return (
    <>
      <div className="bl-page-header">
        <div className="bl-stack-sm">
          <h1 className="bl-h1">Relatórios</h1>
          <span className="bl-muted">Indicadores do período com os dados registrados no Blyse.</span>
        </div>
      </div>
      <div className="bl-row" style={{ alignItems: 'flex-end' }}>
        <div style={{ width: 170 }}><TextField label="De" name="from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></div>
        <div style={{ width: 170 }}><TextField label="Até" name="to" type="date" value={to} onChange={(e) => setTo(e.target.value)} error={valid ? undefined : 'Período inválido'} /></div>
        <span className="bl-spacer" />
        {fin && sales.rows.length > 0 && <Button size="sm" variant="secondary" icon={<Download size={16} />} onClick={exportSales}>Exportar vendas (CSV)</Button>}
      </div>
      {appts.error || sales.error || entries.error ? <Alert tone="danger">Não foi possível carregar parte dos dados.</Alert> : null}

      {loading ? <Card><Skeleton height={120} /></Card> : (A.length === 0 && sales.rows.length === 0 && entries.rows.length === 0) ? (
        <Card><EmptyState icon={<BarChart3 size={26} />} title="Nada registrado neste período" description="Os relatórios usam apenas dados reais: atendimentos, recebimentos e lançamentos." /></Card>
      ) : (
        <>
          {fin && (
            <>
              <h2 className="bl-h2" style={{ margin: '8px 0 0' }}>Faturamento</h2>
              <div className="bl-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))' }}>
                <Stat label="Faturamento" value={formatBRL(revenue)} hint={`${S.length} venda(s)`} />
                <Stat label="Ticket médio" value={S.length ? formatBRL(Math.round(revenue / S.length)) : '–'} />
                <Stat label="Descontos concedidos" value={formatBRL(discounts)} />
                <Stat label="Comissões geradas" value={formatBRL(commissions)} hint={pct(commissions, revenue) + ' do faturamento'} />
              </div>
              <div className="bl-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))' }}>
                <Card title="Por dia"><Bars rows={byDay} format={formatBRL} /></Card>
                <Card title="Por forma de pagamento"><Bars rows={byMethod} format={formatBRL} /></Card>
                <Card title="Por profissional"><Bars rows={byProRevenue} format={formatBRL} /></Card>
                <Card title="Serviços que mais faturam"><Bars rows={byServiceRevenue} format={formatBRL} /></Card>
              </div>

              <h2 className="bl-h2" style={{ margin: '8px 0 0' }}>Resultado gerencial (DRE simplificado)</h2>
              <Card>
                <p className="bl-hint" style={{ marginTop: 0 }}>Por competência (mês a que a receita ou despesa se refere), com lançamentos pagos e em aberto; cancelados ficam de fora.</p>
                <div className="bl-table-wrap"><table className="bl-table">
                  <tbody>
                    <tr><td><strong>Receitas</strong></td><td style={{ textAlign: 'right' }}><strong>{formatBRL(totalIncome)}</strong></td></tr>
                    {incomeByCat.map(([c, v]) => <tr key={`i-${c}`}><td style={{ paddingLeft: 32 }}>{c}</td><td style={{ textAlign: 'right' }}>{formatBRL(v)}</td></tr>)}
                    <tr><td><strong>Despesas</strong></td><td style={{ textAlign: 'right' }}><strong>−{formatBRL(totalExpense)}</strong></td></tr>
                    {expenseByCat.map(([c, v]) => <tr key={`e-${c}`}><td style={{ paddingLeft: 32 }}>{c}</td><td style={{ textAlign: 'right' }}>−{formatBRL(v)}</td></tr>)}
                    <tr><td><strong>Resultado</strong></td><td style={{ textAlign: 'right', fontSize: 18, fontWeight: 800, color: totalIncome - totalExpense < 0 ? 'var(--bl-feedback-danger)' : 'var(--bl-feedback-success)' }}>{formatBRL(totalIncome - totalExpense)}</td></tr>
                    <tr><td className="bl-muted">Margem</td><td style={{ textAlign: 'right' }} className="bl-muted">{pct(totalIncome - totalExpense, totalIncome)}</td></tr>
                  </tbody>
                </table></div>
              </Card>
            </>
          )}

          {ops && (
            <>
              <h2 className="bl-h2" style={{ margin: '8px 0 0' }}>Atendimentos</h2>
              <div className="bl-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))' }}>
                <Stat label="Agendamentos" value={String(A.length)} hint={`${online} online (${pct(online, A.length)})`} />
                <Stat label="Concluídos" value={String(done.length)} hint={pct(done.length, A.length)} />
                <Stat label="Cancelados" value={String(cancelled.length)} hint={pct(cancelled.length, A.length)} />
                <Stat label="Faltas" value={String(noShow.length)} hint={pct(noShow.length, A.length)} />
              </div>
              <div className="bl-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))' }}>
                <Card title="Atendimentos por profissional"><Bars rows={byProCount} format={String} /></Card>
                <Card title="Serviços mais agendados"><Bars rows={byService} format={String} /></Card>
                <Card title="Movimento por dia da semana"><Bars rows={byWeekday} format={String} /></Card>
              </div>
            </>
          )}
        </>
      )}
    </>
  );
}
