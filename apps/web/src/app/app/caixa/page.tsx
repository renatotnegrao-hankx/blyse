'use client';
import { useState } from 'react';
import { ArrowDownCircle, ArrowUpCircle, Lock, Unlock, Wallet } from 'lucide-react';
import { collection, doc, limit, orderBy, query, where } from 'firebase/firestore';
import { Alert, Badge, Button, Card, EmptyState, Skeleton, TextField } from '@/components/ui';
import { Modal } from '@/components/ui/client';
import { formatBRL, formatDateBR, parseBRL } from '@/lib/agenda';
import { friendlyError } from '@/lib/errors';
import { METHOD_LABEL, MOVEMENT_LABEL, type CashMovement, type CashSession } from '@/lib/finance';
import { call, requireFb } from '@/lib/firebase';
import { useLiveDoc, useLiveQuery } from '@/lib/live';
import { useCompany } from '@/lib/session';

const time = (t: { toDate(): Date } | null) => (t ? t.toDate().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '');

type Dialog = null | 'open' | 'close' | 'withdrawal' | 'deposit';

export default function CashPage() {
  const { company, can } = useCompany();
  const db = requireFb().db;
  const base = `companies/${company.id}`;
  const allowed = can('cash.operate') || can('finance.view');
  const operate = can('cash.operate');
  const state = useLiveDoc<{ openSessionId: string | null }>(() => (allowed ? doc(db, `${base}/cashState/current`) : null), `cs-${company.id}`);
  const sid = state.data?.openSessionId ?? null;
  const session = useLiveDoc<Omit<CashSession, 'id'>>(() => (sid ? doc(db, `${base}/cashSessions/${sid}`) : null), `s-${sid}`);
  const moves = useLiveQuery<Omit<CashMovement, 'id'>>(
    () => (sid ? query(collection(db, `${base}/cashMovements`), where('sessionId', '==', sid), orderBy('createdAt', 'desc')) : null), `m-${sid}`);
  const history = useLiveQuery<Omit<CashSession, 'id'>>(
    () => (allowed ? query(collection(db, `${base}/cashSessions`), where('status', '==', 'closed'), orderBy('openedAt', 'desc'), limit(30)) : null), `h-${company.id}`);

  const [dialog, setDialog] = useState<Dialog>(null);
  const [amount, setAmount] = useState('');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const byMethod: Record<string, number> = {};
  for (const m of moves.rows) byMethod[m.method] = (byMethod[m.method] ?? 0) + m.amountCents;
  const expected = (session.data?.openingCents ?? 0) + (byMethod.cash ?? 0);
  const received = moves.rows.filter((m) => m.kind === 'sale' || m.kind === 'refund').reduce((a, m) => a + m.amountCents, 0);
  const cents = amount.trim() ? parseBRL(amount) : null;

  function show(d: Dialog) {
    setDialog(d);
    setAmount('');
    setText('');
    setError(null);
  }
  async function submit() {
    if (cents === null && dialog !== 'open') { setError('Informe um valor válido. Ex.: 50,00'); return; }
    setBusy(true);
    setError(null);
    try {
      if (dialog === 'open') {
        await call('cashOpen', { companyId: company.id, openingCents: cents ?? 0, notes: text });
        setMsg('Caixa aberto.');
      } else if (dialog === 'close') {
        const r = await call<{ differenceCents: number }>('cashClose', { companyId: company.id, countedCents: cents, notes: text });
        setMsg(r.differenceCents === 0 ? 'Caixa fechado sem diferença.' : `Caixa fechado com diferença de ${formatBRL(r.differenceCents)}.`);
      } else if (dialog) {
        await call('cashMove', { companyId: company.id, kind: dialog, amountCents: cents, description: text });
        setMsg(dialog === 'withdrawal' ? 'Sangria registrada.' : 'Suprimento registrado.');
      }
      setDialog(null);
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusy(false);
    }
  }

  if (!allowed) return <Alert tone="warning">Você não tem acesso ao caixa.</Alert>;
  const s = session.data;

  return (
    <>
      <div className="bl-page-header">
        <div className="bl-stack-sm">
          <h1 className="bl-h1">Caixa</h1>
          <span className="bl-muted">Abertura, recebimentos, sangria, suprimento e fechamento com conferência.</span>
        </div>
        {operate && !state.loading && (sid
          ? <Button icon={<Lock size={18} />} onClick={() => show('close')}>Fechar caixa</Button>
          : <Button icon={<Unlock size={18} />} onClick={() => show('open')}>Abrir caixa</Button>)}
      </div>
      {msg && <Alert tone="success">{msg}</Alert>}
      {state.error || history.error ? <Alert tone="danger">Não foi possível carregar o caixa.</Alert> : null}

      {state.loading ? <Card><Skeleton height={80} /></Card> : !sid ? (
        <Card><EmptyState icon={<Wallet size={26} />} title="Caixa fechado" description={operate ? 'Abra o caixa informando o valor em dinheiro na gaveta para começar a receber.' : 'Quem opera o caixa precisa abri-lo.'} /></Card>
      ) : !s ? <Card><Skeleton height={80} /></Card> : (
        <>
          <div className="bl-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))' }}>
            <Card><div className="bl-stat-label">Aberto por</div><div style={{ fontWeight: 700, marginTop: 6 }}>{s.openedByName}</div><div className="bl-caption bl-muted">{formatDateBR(s.date)} às {time(s.openedAt)}</div></Card>
            <Card><div className="bl-stat-label">Abertura (dinheiro)</div><div className="bl-stat-value">{formatBRL(s.openingCents)}</div></Card>
            <Card><div className="bl-stat-label">Esperado na gaveta</div><div className="bl-stat-value">{formatBRL(expected)}</div></Card>
            <Card><div className="bl-stat-label">Recebido (todas as formas)</div><div className="bl-stat-value">{formatBRL(received)}</div><div className="bl-caption bl-muted">já descontados os estornos</div></Card>
          </div>
          <Card title="Por forma de pagamento">
            {Object.keys(byMethod).length === 0 ? <span className="bl-muted">Nenhum movimento ainda.</span> : (
              <div className="bl-row">{Object.entries(byMethod).map(([k, v]) => <Badge key={k} tone="brand">{METHOD_LABEL[k] ?? k}: {formatBRL(v)}</Badge>)}</div>
            )}
          </Card>
          <Card title="Movimentos" action={operate ? (
            <div className="bl-row">
              <Button size="sm" variant="secondary" icon={<ArrowUpCircle size={16} />} onClick={() => show('withdrawal')}>Sangria</Button>
              <Button size="sm" variant="secondary" icon={<ArrowDownCircle size={16} />} onClick={() => show('deposit')}>Suprimento</Button>
            </div>
          ) : undefined}>
            {moves.loading ? <Skeleton height={60} /> : moves.rows.length === 0 ? <span className="bl-muted">Nenhum movimento neste caixa.</span> : (
              <div className="bl-table-wrap"><table className="bl-table">
                <thead><tr><th>Hora</th><th>Tipo</th><th>Descrição</th><th>Forma</th><th style={{ textAlign: 'right' }}>Valor</th></tr></thead>
                <tbody>{moves.rows.map((m) => (
                  <tr key={m.id}>
                    <td>{time(m.createdAt)}</td><td>{MOVEMENT_LABEL[m.kind]}</td><td>{m.description}<div className="bl-caption bl-muted">{m.createdByName}</div></td>
                    <td>{METHOD_LABEL[m.method]}</td>
                    <td style={{ textAlign: 'right', color: m.amountCents < 0 ? 'var(--bl-feedback-danger)' : undefined, fontWeight: 600 }}>{formatBRL(m.amountCents)}</td>
                  </tr>
                ))}</tbody>
              </table></div>
            )}
          </Card>
        </>
      )}

      <Card title="Caixas anteriores">
        {history.loading ? <Skeleton height={60} /> : history.rows.length === 0 ? <span className="bl-muted">Nenhum caixa fechado ainda.</span> : (
          <div className="bl-table-wrap"><table className="bl-table">
            <thead><tr><th>Data</th><th>Abertura / fechamento</th><th style={{ textAlign: 'right' }}>Esperado</th><th style={{ textAlign: 'right' }}>Contado</th><th style={{ textAlign: 'right' }}>Diferença</th></tr></thead>
            <tbody>{history.rows.map((h) => (
              <tr key={h.id}>
                <td>{formatDateBR(h.date)}</td>
                <td>{h.openedByName} {time(h.openedAt)} → {h.closedByName} {time(h.closedAt)}
                  {h.totals && <div className="bl-caption bl-muted">{Object.entries(h.totals).map(([k, v]) => `${METHOD_LABEL[k] ?? k} ${formatBRL(v)}`).join(' · ')}</div>}</td>
                <td style={{ textAlign: 'right' }}>{formatBRL(h.expectedCashCents ?? 0)}</td>
                <td style={{ textAlign: 'right' }}>{formatBRL(h.countedCents ?? 0)}</td>
                <td style={{ textAlign: 'right' }}>{h.differenceCents ? <Badge tone="danger">{formatBRL(h.differenceCents)}</Badge> : <Badge tone="success">OK</Badge>}</td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </Card>

      <Modal open={dialog !== null} onClose={() => setDialog(null)}
        title={dialog === 'open' ? 'Abrir caixa' : dialog === 'close' ? 'Fechar caixa' : dialog === 'withdrawal' ? 'Sangria (retirada de dinheiro)' : 'Suprimento (reforço de dinheiro)'}>
        <div className="bl-stack">
          {dialog === 'close' && <Alert tone="info">Conte o dinheiro da gaveta e informe o valor. O sistema compara com o esperado ({formatBRL(expected)}).</Alert>}
          <TextField label={dialog === 'open' ? 'Dinheiro na gaveta (troco inicial)' : dialog === 'close' ? 'Dinheiro contado na gaveta' : 'Valor'} name="amount"
            inputMode="decimal" placeholder="0,00" value={amount} onChange={(e) => setAmount(e.target.value)} />
          <TextField label={dialog === 'withdrawal' || dialog === 'deposit' ? 'Motivo' : 'Observações'} name="text" optional={dialog === 'open' || dialog === 'close'}
            maxLength={200} value={text} onChange={(e) => setText(e.target.value)} placeholder={dialog === 'withdrawal' ? 'Ex.: depósito no banco' : undefined} />
          {error && <Alert tone="danger">{error}</Alert>}
          <div className="bl-row" style={{ justifyContent: 'flex-end' }}>
            <Button variant="ghost" onClick={() => setDialog(null)}>Voltar</Button>
            <Button loading={busy} onClick={submit}>{dialog === 'open' ? 'Abrir' : dialog === 'close' ? 'Fechar caixa' : 'Registrar'}</Button>
          </div>
        </div>
      </Modal>
    </>
  );
}
