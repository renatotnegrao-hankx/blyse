/** Cloud Functions do financeiro (Fase 3). Regras de negócio em finance.ts e money.ts. */
import type { Actor } from './booking';
import { BlyError } from './domain';
import {
  cancelTransaction, cashAdjust, checkoutAppointment, closeCash, closeCommissions, openCash, refundSale, saveCommissionRules,
  saveTransaction, settleTransaction,
} from './finance';
import { callable, data, db, loadMember, reqStr, requireUser } from './http';
import { cents, isMethod, parsePayments, pctOrNull } from './money';
import { auditOf } from './audit';

async function ctx(req: Parameters<Parameters<typeof callable>[0]>[0]) {
  const user = requireUser(req);
  const d = data(req);
  const companyId = reqStr(d, 'companyId');
  const m = await loadMember(companyId, user.uid);
  if (!m || m.status !== 'active') throw new BlyError('BLY_FORBIDDEN', 'Você não tem acesso a esta empresa.');
  const actor: Actor = { uid: user.uid, role: m.role, perms: m.perms, status: m.status };
  return { d, companyId, actor };
}
const str = (v: unknown, max = 500) => (typeof v === 'string' ? v.slice(0, max) : '');

// ------------------------------------------------------------------ caixa
export const cashOpen = callable(async (req) => {
  const { d, companyId, actor } = await ctx(req);
  return { sessionId: await openCash(db, companyId, actor, cents(d.openingCents), str(d.notes, 300)) };
});

export const cashMove = callable(async (req) => {
  const { d, companyId, actor } = await ctx(req);
  if (d.kind !== 'withdrawal' && d.kind !== 'deposit') throw new BlyError('BLY_INVALID', 'Tipo de movimento inválido.');
  return { id: await cashAdjust(db, companyId, actor, d.kind, cents(d.amountCents, { positive: true }), str(d.description, 200)) };
});

export const cashClose = callable(async (req) => {
  const { d, companyId, actor } = await ctx(req);
  return closeCash(db, companyId, actor, cents(d.countedCents), str(d.notes, 300));
});

// ------------------------------------------------------------------ recebimento e estorno
export const checkout = callable(async (req) => {
  const { d, companyId, actor } = await ctx(req);
  return checkoutAppointment(db, companyId, actor, {
    appointmentId: reqStr(d, 'appointmentId'), discountCents: cents(d.discountCents ?? 0), payments: parsePayments(d.payments), notes: str(d.notes, 300),
  });
});

export const refund = callable(async (req) => {
  const { d, companyId, actor } = await ctx(req);
  return refundSale(db, companyId, actor, reqStr(d, 'saleId'), str(d.reason, 300));
});

// ------------------------------------------------------------------ lançamentos
export const saveFinanceEntry = callable(async (req) => {
  const { d, companyId, actor } = await ctx(req);
  const id = typeof d.id === 'string' && d.id ? d.id : null;
  const kind = d.kind === 'income' ? 'income' : d.kind === 'expense' ? 'expense' : null;
  if (!kind) throw new BlyError('BLY_INVALID', 'Tipo inválido.');
  return {
    id: await saveTransaction(db, companyId, actor, id, {
      kind, category: str(d.category, 40), description: str(d.description, 160), amountCents: cents(d.amountCents, { positive: true }),
      dueDate: str(d.dueDate, 10), competenceDate: str(d.competenceDate, 10) || undefined, counterpart: str(d.counterpart, 120), notes: str(d.notes, 500),
    }),
  };
});

export const settleFinanceEntry = callable(async (req) => {
  const { d, companyId, actor } = await ctx(req);
  if (!isMethod(d.method)) throw new BlyError('BLY_INVALID', 'Forma de pagamento inválida.');
  return settleTransaction(db, companyId, actor, reqStr(d, 'id'), d.method, str(d.paidDate, 10), d.viaCash === true);
});

export const cancelFinanceEntry = callable(async (req) => {
  const { d, companyId, actor } = await ctx(req);
  return cancelTransaction(db, companyId, actor, reqStr(d, 'id'), str(d.reason, 300));
});

// ------------------------------------------------------------------ comissões
export const closeCommissionPeriod = callable(async (req) => {
  const { d, companyId, actor } = await ctx(req);
  return closeCommissions(db, companyId, actor, reqStr(d, 'professionalUid'), str(d.from, 10), str(d.to, 10));
});

export const saveCommissionSettings = callable(async (req) => {
  const { d, companyId, actor } = await ctx(req);
  const raw = (d.overrides && typeof d.overrides === 'object' ? d.overrides : {}) as Record<string, unknown>;
  const overrides: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw).slice(0, 200)) {
    const pct = pctOrNull(v);
    if (pct !== null && /^[A-Za-z0-9_-]{1,40}$/.test(k)) overrides[k] = pct;
  }
  await saveCommissionRules(db, companyId, actor, reqStr(d, 'uid'), pctOrNull(d.defaultPct), overrides);
  return { ok: true };
});

// ------------------------------------------------------------------ auditoria (valores financeiros, sem dados pessoais sensíveis)
export const auditCashSessions = auditOf('cashSessions', 'cashSession');
export const auditSales = auditOf('sales', 'sale');
export const auditTransactions = auditOf('transactions', 'transaction');
export const auditCommissionPayouts = auditOf('commissionPayouts', 'commissionPayout');
