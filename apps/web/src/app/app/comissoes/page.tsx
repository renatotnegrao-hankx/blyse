'use client';
import { useMemo, useState } from 'react';
import { Download, Percent, Settings2 } from 'lucide-react';
import { collection, limit, orderBy, query, where } from 'firebase/firestore';
import { Alert, Badge, Button, Card, EmptyState, Skeleton, TextField } from '@/components/ui';
import { Modal } from '@/components/ui/client';
import { formatBRL, formatDateBR, todayISO, type Professional, type Service } from '@/lib/agenda';
import { friendlyError } from '@/lib/errors';
import { downloadCSV, firstOfMonth, lastOfMonth, toCSV, type Commission, type Payout } from '@/lib/finance';
import { call, requireFb } from '@/lib/firebase';
import { useLiveQuery } from '@/lib/live';
import { useCompany } from '@/lib/session';

type ProRules = Omit<Professional, 'id'> & { commission?: { defaultPct: number | null; overrides: Record<string, number> } };
const PAYOUT_STATUS = { pending: { label: 'A pagar', tone: 'warning' }, paid: { label: 'Pago', tone: 'success' }, cancelled: { label: 'Cancelado', tone: 'neutral' } } as const;

export default function CommissionsPage() {
  const { company, can, member } = useCompany();
  const db = requireFb().db;
  const base = `companies/${company.id}`;
  const all = can('commissions.view_all') || can('commissions.manage');
  const own = can('commissions.view_own');
  const manage = can('commissions.manage');
  const today = todayISO();
  const [from, setFrom] = useState(firstOfMonth(today));
  const [to, setTo] = useState(lastOfMonth(today));
  const valid = from <= to;

  const rows = useLiveQuery<Omit<Commission, 'id'>>(() => {
    if (!valid) return null;
    const c = collection(db, `${base}/commissions`);
    if (all) return query(c, where('date', '>=', from), where('date', '<=', to), orderBy('date', 'desc'));
    if (own) return query(c, where('professionalUid', '==', member.uid), where('date', '>=', from), where('date', '<=', to), orderBy('date', 'desc'));
    return null;
  }, `com-${company.id}-${from}-${to}-${all}`);
  const payouts = useLiveQuery<Omit<Payout, 'id'>>(() => {
    const c = collection(db, `${base}/commissionPayouts`);
    if (all) return query(c, orderBy('createdAt', 'desc'), limit(30));
    if (own) return query(c, where('professionalUid', '==', member.uid), orderBy('createdAt', 'desc'), limit(30));
    return null;
  }, `pay-${company.id}-${all}`);
  const pros = useLiveQuery<ProRules>(() => (manage ? collection(db, `${base}/professionals`) : null), `pros-${company.id}-${manage}`);
  const services = useLiveQuery<Omit<Service, 'id'>>(() => (manage ? collection(db, `${base}/services`) : null), `svc-${company.id}-${manage}`);

  const live = rows.rows.filter((r) => r.status !== 'cancelled');
  const byPro = useMemo(() => {
    const m = new Map<string, { name: string; open: number; closed: number; count: number }>();
    for (const r of live) {
      const e = m.get(r.professionalUid) ?? { name: r.professionalName, open: 0, closed: 0, count: 0 };
      if (r.status === 'open') e.open += r.amountCents; else e.closed += r.amountCents;
      e.count += 1;
      m.set(r.professionalUid, e);
    }
    return [...m.entries()].sort((a, b) => a[1].name.localeCompare(b[1].name, 'pt-BR'));
  }, [live]);

  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ uid: string; name: string; defaultPct: string; overrides: Record<string, string> } | null>(null);

  async function closePeriod(uid: string, name: string) {
    setBusy(uid);
    setError(null);
    try {
      const r = await call<{ totalCents: number; count: number }>('closeCommissionPeriod', { companyId: company.id, professionalUid: uid, from, to });
      setMsg(`Fechamento de ${name}: ${formatBRL(r.totalCents)} (${r.count} item(ns)). A conta a pagar foi criada em Contas.`);
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusy(null);
    }
  }
  async function saveRules() {
    if (!editing) return;
    const parse = (v: string) => (v.trim() === '' ? null : Number(v.replace(',', '.')));
    const overrides: Record<string, number> = {};
    for (const [k, v] of Object.entries(editing.overrides)) { const n = parse(v); if (n !== null) overrides[k] = n; }
    const bad = [parse(editing.defaultPct), ...Object.values(overrides)].some((n) => n !== null && (!Number.isFinite(n) || n < 0 || n > 100));
    if (bad) { setError('Use percentuais entre 0 e 100.'); return; }
    setBusy('rules');
    setError(null);
    try {
      await call('saveCommissionSettings', { companyId: company.id, uid: editing.uid, defaultPct: parse(editing.defaultPct), overrides });
      setMsg(`Regras de ${editing.name} salvas. Valem para os próximos recebimentos.`);
      setEditing(null);
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusy(null);
    }
  }
  function exportCSV() {
    downloadCSV(`comissoes-${from}-a-${to}.csv`, toCSV(
      ['Data', 'Profissional', 'Cliente', 'Serviço', 'Base (R$)', '%', 'Comissão (R$)', 'Situação'],
      live.map((r) => [r.date, r.professionalName, r.clientName, r.serviceName, r.baseCents, String(r.pct).replace('.', ','), r.amountCents, r.status === 'open' ? 'Em aberto' : 'Fechada']),
    ));
  }

  if (!all && !own) return <Alert tone="warning">Você não tem acesso às comissões.</Alert>;
  const activeServices = services.rows.filter((s) => s.active).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));

  return (
    <>
      <div className="bl-page-header">
        <div className="bl-stack-sm">
          <h1 className="bl-h1">{all ? 'Comissões' : 'Minhas comissões'}</h1>
          <span className="bl-muted">Calculadas a cada recebimento, sobre o valor líquido (após desconto) de cada serviço.</span>
        </div>
      </div>
      {msg && <Alert tone="success">{msg}</Alert>}
      {error && !editing && <Alert tone="danger">{error}</Alert>}
      {rows.error || payouts.error ? <Alert tone="danger">Não foi possível carregar as comissões.</Alert> : null}

      <div className="bl-row" style={{ alignItems: 'flex-end' }}>
        <div style={{ width: 170 }}><TextField label="De" name="from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></div>
        <div style={{ width: 170 }}><TextField label="Até" name="to" type="date" value={to} onChange={(e) => setTo(e.target.value)} error={valid ? undefined : 'Período inválido'} /></div>
        <span className="bl-spacer" />
        {live.length > 0 && <Button size="sm" variant="secondary" icon={<Download size={16} />} onClick={exportCSV}>Exportar CSV</Button>}
      </div>

      <Card title="Resumo do período" flat>
        {rows.loading ? <Skeleton height={60} /> : byPro.length === 0 ? (
          <EmptyState icon={<Percent size={26} />} title="Nenhuma comissão no período" description="As comissões aparecem quando um atendimento é recebido." />
        ) : (
          <div className="bl-table-wrap"><table className="bl-table">
            <thead><tr><th>Profissional</th><th style={{ textAlign: 'right' }}>Itens</th><th style={{ textAlign: 'right' }}>Já fechado</th><th style={{ textAlign: 'right' }}>Em aberto</th>{manage && <th />}</tr></thead>
            <tbody>{byPro.map(([uid, e]) => (
              <tr key={uid}>
                <td><strong>{e.name}</strong></td>
                <td style={{ textAlign: 'right' }}>{e.count}</td>
                <td style={{ textAlign: 'right' }}>{formatBRL(e.closed)}</td>
                <td style={{ textAlign: 'right', fontWeight: 700 }}>{formatBRL(e.open)}</td>
                {manage && <td style={{ textAlign: 'right' }}>{e.open > 0 && <Button size="sm" loading={busy === uid} onClick={() => closePeriod(uid, e.name)}>Fechar período</Button>}</td>}
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </Card>

      {live.length > 0 && (
        <Card title="Detalhe" flat>
          <div className="bl-table-wrap"><table className="bl-table">
            <thead><tr><th>Data</th>{all && <th>Profissional</th>}<th>Cliente / serviço</th><th style={{ textAlign: 'right' }}>Base</th><th style={{ textAlign: 'right' }}>%</th><th style={{ textAlign: 'right' }}>Comissão</th><th /></tr></thead>
            <tbody>{live.map((r) => (
              <tr key={r.id}>
                <td>{formatDateBR(r.date)}</td>
                {all && <td>{r.professionalName}</td>}
                <td>{r.clientName}<div className="bl-caption bl-muted">{r.serviceName}{r.kind === 'reversal' ? ' · ajuste de estorno' : ''}</div></td>
                <td style={{ textAlign: 'right' }}>{formatBRL(r.baseCents)}</td>
                <td style={{ textAlign: 'right' }}>{String(r.pct).replace('.', ',')}%</td>
                <td style={{ textAlign: 'right', fontWeight: 700, color: r.amountCents < 0 ? 'var(--bl-feedback-danger)' : undefined }}>{formatBRL(r.amountCents)}</td>
                <td>{r.status === 'open' ? <Badge tone="warning">Em aberto</Badge> : <Badge tone="success">Fechada</Badge>}</td>
              </tr>
            ))}</tbody>
          </table></div>
        </Card>
      )}

      <Card title="Fechamentos" flat>
        {payouts.loading ? <Skeleton height={60} /> : payouts.rows.length === 0 ? <span className="bl-muted" style={{ padding: 12, display: 'block' }}>Nenhum fechamento ainda.</span> : (
          <div className="bl-table-wrap"><table className="bl-table">
            <thead><tr><th>Período</th>{all && <th>Profissional</th>}<th style={{ textAlign: 'right' }}>Itens</th><th style={{ textAlign: 'right' }}>Total</th><th>Situação</th></tr></thead>
            <tbody>{payouts.rows.map((p) => (
              <tr key={p.id}>
                <td>{formatDateBR(p.from)} a {formatDateBR(p.to)}</td>
                {all && <td>{p.professionalName}</td>}
                <td style={{ textAlign: 'right' }}>{p.count}</td>
                <td style={{ textAlign: 'right', fontWeight: 700 }}>{formatBRL(p.totalCents)}</td>
                <td><Badge tone={PAYOUT_STATUS[p.status].tone}>{PAYOUT_STATUS[p.status].label}</Badge>{p.paidDate && <span className="bl-caption bl-muted"> em {formatDateBR(p.paidDate)}</span>}</td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
        {manage && <p className="bl-hint" style={{ margin: 12 }}>O pagamento do fechamento é feito em Contas a pagar. Cancelar a conta reabre as comissões.</p>}
      </Card>

      {manage && (
        <Card title="Regras de comissão por profissional">
          <p className="bl-hint" style={{ marginTop: 0 }}>Ordem: exceção do profissional para o serviço → percentual do serviço (em Serviços) → padrão do profissional → 0%.</p>
          {pros.loading ? <Skeleton height={40} /> : (
            <div className="bl-stack-sm">{pros.rows.filter((p) => p.inAgenda).map((p) => (
              <div key={p.uid} className="bl-list-item">
                <span style={{ flex: 1 }}><strong>{p.displayName}</strong>
                  <div className="bl-caption bl-muted">Padrão: {p.commission?.defaultPct ?? '—'}{p.commission?.defaultPct != null ? '%' : ''}{Object.keys(p.commission?.overrides ?? {}).length ? ` · ${Object.keys(p.commission!.overrides).length} exceção(ões)` : ''}</div></span>
                <Button size="sm" variant="secondary" icon={<Settings2 size={16} />} onClick={() => {
                  setError(null);
                  setEditing({ uid: p.uid, name: p.displayName, defaultPct: p.commission?.defaultPct != null ? String(p.commission.defaultPct) : '',
                    overrides: Object.fromEntries(Object.entries(p.commission?.overrides ?? {}).map(([k, v]) => [k, String(v)])) });
                }}>Configurar</Button>
              </div>
            ))}</div>
          )}
        </Card>
      )}

      <Modal open={editing !== null} onClose={() => setEditing(null)} title={`Comissão — ${editing?.name ?? ''}`} wide>
        {editing && (
          <div className="bl-stack">
            <TextField label="Percentual padrão (%)" name="default" optional inputMode="decimal" value={editing.defaultPct}
              hint="Usado nos serviços sem percentual próprio." onChange={(e) => setEditing({ ...editing, defaultPct: e.target.value })} />
            <div className="bl-label">Exceções por serviço (deixe vazio para seguir a regra geral)</div>
            <div className="bl-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))' }}>
              {activeServices.map((s) => (
                <TextField key={s.id} label={`${s.name} (serviço: ${s.commissionPct ?? '—'}${s.commissionPct != null ? '%' : ''})`} name={`o-${s.id}`} optional inputMode="decimal"
                  value={editing.overrides[s.id] ?? ''} onChange={(e) => setEditing({ ...editing, overrides: { ...editing.overrides, [s.id]: e.target.value } })} />
              ))}
            </div>
            {error && <Alert tone="danger">{error}</Alert>}
            <div className="bl-row" style={{ justifyContent: 'flex-end' }}>
              <Button variant="ghost" onClick={() => setEditing(null)}>Voltar</Button>
              <Button loading={busy === 'rules'} onClick={saveRules}>Salvar regras</Button>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}
