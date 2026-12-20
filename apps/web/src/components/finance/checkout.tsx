'use client';
import Link from 'next/link';
import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { doc } from 'firebase/firestore';
import { Alert, Button, SelectField, Skeleton, TextField } from '@/components/ui';
import { formatBRL, parseBRL, type Appointment } from '@/lib/agenda';
import { friendlyError } from '@/lib/errors';
import { METHODS, METHOD_LABEL, type Method } from '@/lib/finance';
import { call, requireFb } from '@/lib/firebase';
import { useLiveDoc } from '@/lib/live';
import { useCompany } from '@/lib/session';

type Row = { method: Method; amount: string };
const toInput = (cents: number) => (cents / 100).toFixed(2).replace('.', ',');

/** Recebimento do atendimento: desconto, uma ou mais formas de pagamento e conferência do total. */
export function CheckoutPanel({ appt, onBack, onDone }: { appt: Appointment; onBack: () => void; onDone: (msg: string) => void }) {
  const { company, can } = useCompany();
  const db = requireFb().db;
  const cash = useLiveDoc<{ openSessionId: string | null }>(() => doc(db, `companies/${company.id}/cashState/current`), `cash-${company.id}`);
  const canDiscount = can('cash.operate') || can('finance.manage');
  const subtotal = appt.services.reduce((a, s) => a + s.priceCents, 0);
  const [discount, setDiscount] = useState('');
  const discountCents = discount.trim() ? parseBRL(discount) : 0;
  const total = subtotal - (discountCents ?? 0);
  const [rows, setRows] = useState<Row[]>([{ method: 'pix', amount: toInput(subtotal) }]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const parsed = rows.map((r) => ({ method: r.method, amountCents: parseBRL(r.amount || '0') }));
  const paid = parsed.reduce((a, p) => a + (p.amountCents ?? 0), 0);
  const invalid = discountCents === null || total < 0 || parsed.some((p) => p.amountCents === null);
  const diff = total - paid;
  const cashIn = parsed.filter((p) => p.method === 'cash').reduce((a, p) => a + (p.amountCents ?? 0), 0);
  const ready = !invalid && diff === 0 && (total === 0 || paid > 0);
  const open = Boolean(cash.data?.openSessionId);

  const setRow = (i: number, patch: Partial<Row>) => setRows((rs) => rs.map((r, k) => (k === i ? { ...r, ...patch } : r)));
  const fillLast = () => {
    if (invalid) return;
    setRows((rs) => {
      const others = rs.slice(0, -1).reduce((a, r) => a + (parseBRL(r.amount || '0') ?? 0), 0);
      return rs.map((r, k) => (k === rs.length - 1 ? { ...r, amount: toInput(Math.max(0, total - others)) } : r));
    });
  };

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      await call('checkout', {
        companyId: company.id, appointmentId: appt.id, discountCents: discountCents ?? 0,
        payments: parsed.filter((p) => (p.amountCents ?? 0) > 0),
      });
      onDone(`Recebido ${formatBRL(total)}. Atendimento concluído.`);
    } catch (e) {
      setError(friendlyError(e, 'Não foi possível registrar o recebimento.'));
    } finally {
      setBusy(false);
    }
  }

  if (cash.loading) return <Skeleton height={120} />;
  if (!open) {
    return (
      <div className="bl-stack">
        <Alert tone="warning">O caixa está fechado. Abra o caixa para registrar recebimentos.</Alert>
        <div className="bl-row" style={{ justifyContent: 'flex-end' }}>
          <Button variant="ghost" onClick={onBack}>Voltar</Button>
          {can('cash.operate') && <Link className="bl-btn bl-btn--primary" href={`/app/caixa?e=${company.id}`}>Ir para o caixa</Link>}
        </div>
      </div>
    );
  }

  return (
    <div className="bl-stack">
      <table className="bl-table" style={{ fontSize: 14 }}>
        <tbody>
          {appt.services.map((s) => <tr key={s.id}><td>{s.name}</td><td style={{ textAlign: 'right' }}>{formatBRL(s.priceCents)}</td></tr>)}
          <tr><td><strong>Subtotal</strong></td><td style={{ textAlign: 'right' }}><strong>{formatBRL(subtotal)}</strong></td></tr>
        </tbody>
      </table>
      {canDiscount && (
        <TextField label="Desconto (R$)" name="discount" optional inputMode="decimal" placeholder="0,00" value={discount}
          onChange={(e) => setDiscount(e.target.value)} error={discountCents === null ? 'Valor inválido. Ex.: 10,00' : total < 0 ? 'Maior que o total.' : undefined} />
      )}
      <div className="bl-row" style={{ justifyContent: 'space-between' }}>
        <span className="bl-stat-label">Total a receber</span>
        <span className="bl-stat-value" style={{ marginTop: 0 }}>{formatBRL(Math.max(total, 0))}</span>
      </div>

      <fieldset className="bl-stack-sm" style={{ border: 0, padding: 0, margin: 0 }}>
        <legend className="bl-label">Pagamento</legend>
        {rows.map((r, i) => (
          <div key={i} className="bl-row" style={{ flexWrap: 'nowrap', alignItems: 'flex-end' }}>
            <div style={{ flex: 1 }}>
              <SelectField label={`Forma ${rows.length > 1 ? i + 1 : ''}`.trim()} name={`m${i}`} value={r.method}
                onChange={(e) => setRow(i, { method: e.target.value as Method })} options={METHODS.map((m) => ({ value: m, label: METHOD_LABEL[m]! }))} />
            </div>
            <div style={{ width: 140 }}>
              <TextField label="Valor" name={`v${i}`} inputMode="decimal" value={r.amount} onChange={(e) => setRow(i, { amount: e.target.value })}
                error={parseBRL(r.amount || '0') === null ? 'Inválido' : undefined} />
            </div>
            {rows.length > 1 && (
              <Button variant="ghost" size="sm" aria-label="Remover forma de pagamento" icon={<Trash2 size={16} />} onClick={() => setRows((rs) => rs.filter((_, k) => k !== i))} />
            )}
          </div>
        ))}
        <div className="bl-row">
          {rows.length < 4 && <Button variant="ghost" size="sm" icon={<Plus size={16} />} onClick={() => setRows((rs) => [...rs, { method: 'cash', amount: toInput(Math.max(0, diff)) }])}>Dividir pagamento</Button>}
          <span className="bl-spacer" />
          {diff !== 0 && !invalid && <Button variant="ghost" size="sm" onClick={fillLast}>Ajustar último valor</Button>}
        </div>
        {!invalid && diff !== 0 && (
          <span className="bl-hint" role="status" style={{ color: 'var(--bl-feedback-danger)' }}>
            {diff > 0 ? `Faltam ${formatBRL(diff)}` : `Passou ${formatBRL(-diff)} do total`} — a soma dos pagamentos deve ser igual ao total.
          </span>
        )}
        {cashIn > 0 && <span className="bl-hint">Dinheiro entra no caixa aberto. Troco é dado da gaveta e não precisa ser lançado.</span>}
      </fieldset>

      {error && <Alert tone="danger">{error}</Alert>}
      <div className="bl-row" style={{ justifyContent: 'flex-end' }}>
        <Button variant="ghost" onClick={onBack}>Voltar</Button>
        <Button disabled={!ready} loading={busy} onClick={submit}>Confirmar recebimento</Button>
      </div>
    </div>
  );
}
