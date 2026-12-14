/**
 * Núcleo do financeiro (Fase 3): caixa, recebimento de atendimentos, estorno,
 * lançamentos (contas a pagar/receber) e fechamento de comissões.
 *
 * Princípios:
 * - Valores em centavos inteiros; datas de negócio em 'YYYY-MM-DD' no fuso da empresa.
 * - Nada é apagado: cancelar/estornar muda a situação e registra quem, quando e por quê.
 * - Um caixa aberto por empresa, serializado pelo documento `cashState/current`.
 * - Toda operação é uma transação do Firestore (tudo ou nada).
 */
import { FieldValue, type Firestore, type Transaction } from 'firebase-admin/firestore';
import type { Actor } from './booking';
import { BlyError, hasPerm } from './domain';
import {
  checkCategory, commissionPctFor, computeCheckout, cashSummary, type CheckoutItem, type CommissionRules, type Method, type Payment,
} from './money';
import { DEFAULT_TZ, isDateStr, utcToLocal } from './time';

const P = (c: string) => ({
  company: `companies/${c}`,
  cashState: `companies/${c}/cashState/current`,
  sessions: `companies/${c}/cashSessions`,
  movements: `companies/${c}/cashMovements`,
  sales: `companies/${c}/sales`,
  transactions: `companies/${c}/transactions`,
  commissions: `companies/${c}/commissions`,
  payouts: `companies/${c}/commissionPayouts`,
  appointment: (id: string) => `companies/${c}/appointments/${id}`,
  client: (id: string) => `companies/${c}/clients/${id}`,
  service: (id: string) => `companies/${c}/services/${id}`,
  pro: (uid: string) => `companies/${c}/professionals/${uid}`,
  member: (uid: string) => `companies/${c}/members/${uid}`,
});

export const need = (actor: Actor, ...keys: string[]) => {
  if (!keys.some((k) => hasPerm(actor, k))) throw new BlyError('BLY_FORBIDDEN', 'Você não tem permissão para esta ação.');
};

async function today(tx: Transaction, db: Firestore, c: string) {
  const tz = ((await tx.get(db.doc(P(c).company))).get('timezone') as string | undefined) || DEFAULT_TZ;
  return utcToLocal(Date.now(), tz).date;
}

async function nameOf(tx: Transaction, db: Firestore, c: string, uid: string) {
  return ((await tx.get(db.doc(P(c).member(uid)))).get('displayName') as string | undefined) ?? '';
}

/** Lê o caixa aberto (ou null) dentro da transação. */
async function openSession(tx: Transaction, db: Firestore, c: string) {
  const state = await tx.get(db.doc(P(c).cashState));
  const id = state.get('openSessionId') as string | null | undefined;
  if (!id) return null;
  const s = await tx.get(db.doc(`${P(c).sessions}/${id}`));
  return s.exists && s.get('status') === 'open' ? { id, ref: s.ref, data: s.data()! } : null;
}

function addMovement(tx: Transaction, db: Firestore, c: string, m: {
  sessionId: string; kind: 'sale' | 'refund' | 'withdrawal' | 'deposit' | 'bill'; method: Method; amountCents: number;
  description: string; actor: Actor; actorName: string; saleId?: string | null; transactionId?: string | null;
}) {
  const ref = db.collection(P(c).movements).doc();
  tx.create(ref, {
    sessionId: m.sessionId, kind: m.kind, method: m.method, amountCents: m.amountCents, description: m.description.slice(0, 200),
    saleId: m.saleId ?? null, transactionId: m.transactionId ?? null,
    createdAt: FieldValue.serverTimestamp(), createdBy: m.actor.uid, createdByName: m.actorName,
  });
  return ref.id;
}

// ============================================================= CAIXA
export async function openCash(db: Firestore, c: string, actor: Actor, openingCents: number, notes = '') {
  need(actor, 'cash.operate');
  return db.runTransaction(async (tx) => {
    if (await openSession(tx, db, c)) throw new BlyError('BLY_CASH_OPEN', 'Já existe um caixa aberto. Feche-o antes de abrir outro.');
    const date = await today(tx, db, c);
    const name = await nameOf(tx, db, c, actor.uid);
    const ref = db.collection(P(c).sessions).doc();
    tx.create(ref, {
      status: 'open', date, openingCents, notes: notes.slice(0, 300),
      openedAt: FieldValue.serverTimestamp(), openedBy: actor.uid, openedByName: name,
      closedAt: null, closedBy: null, closedByName: null, countedCents: null, expectedCashCents: null, differenceCents: null, totals: null,
      updatedAt: FieldValue.serverTimestamp(), updatedBy: actor.uid,
    });
    tx.set(db.doc(P(c).cashState), { openSessionId: ref.id, updatedAt: FieldValue.serverTimestamp() });
    return ref.id;
  });
}

/** Sangria (retirada) ou suprimento (reforço) em dinheiro. */
export async function cashAdjust(db: Firestore, c: string, actor: Actor, kind: 'withdrawal' | 'deposit', amountCents: number, description: string) {
  need(actor, 'cash.operate');
  if (amountCents <= 0) throw new BlyError('BLY_INVALID', 'Informe um valor maior que zero.');
  if (description.trim().length < 3) throw new BlyError('BLY_INVALID', 'Descreva o motivo.');
  return db.runTransaction(async (tx) => {
    const s = await openSession(tx, db, c);
    if (!s) throw new BlyError('BLY_CASH_CLOSED', 'Abra o caixa antes.');
    const name = await nameOf(tx, db, c, actor.uid);
    return addMovement(tx, db, c, {
      sessionId: s.id, kind, method: 'cash', amountCents: kind === 'withdrawal' ? -amountCents : amountCents,
      description, actor, actorName: name,
    });
  });
}

export async function closeCash(db: Firestore, c: string, actor: Actor, countedCents: number, notes = '') {
  need(actor, 'cash.operate');
  return db.runTransaction(async (tx) => {
    const s = await openSession(tx, db, c);
    if (!s) throw new BlyError('BLY_CASH_CLOSED', 'Não há caixa aberto.');
    const moves = await tx.get(db.collection(P(c).movements).where('sessionId', '==', s.id));
    const sum = cashSummary(s.data.openingCents as number, moves.docs.map((d) => ({ method: d.get('method'), amountCents: d.get('amountCents') })));
    const name = await nameOf(tx, db, c, actor.uid);
    const result = { expectedCashCents: sum.expectedCashCents, countedCents, differenceCents: countedCents - sum.expectedCashCents, totals: sum.byMethod };
    tx.update(s.ref, {
      status: 'closed', ...result, closingNotes: notes.slice(0, 300),
      closedAt: FieldValue.serverTimestamp(), closedBy: actor.uid, closedByName: name,
      updatedAt: FieldValue.serverTimestamp(), updatedBy: actor.uid,
    });
    tx.set(db.doc(P(c).cashState), { openSessionId: null, updatedAt: FieldValue.serverTimestamp() });
    return result;
  });
}

// ============================================================= RECEBIMENTO
export type CheckoutRequest = { appointmentId: string; discountCents: number; payments: Payment[]; notes?: string };

/** Recebe um atendimento: gera venda, receita, comissões e movimentos de caixa; conclui o atendimento. */
export async function checkoutAppointment(db: Firestore, c: string, actor: Actor, req: CheckoutRequest) {
  need(actor, 'payments.receive');
  if (req.discountCents > 0 && !hasPerm(actor, 'finance.manage') && !hasPerm(actor, 'cash.operate')) {
    throw new BlyError('BLY_FORBIDDEN', 'Você não pode conceder descontos.');
  }
  return db.runTransaction(async (tx) => {
    const p = P(c);
    const apRef = db.doc(p.appointment(req.appointmentId));
    const ap = (await tx.get(apRef)).data();
    if (!ap) throw new BlyError('BLY_NOT_FOUND', 'Atendimento não encontrado.');
    if (ap.saleId && ap.paymentStatus === 'paid') throw new BlyError('BLY_ALREADY_PAID', 'Este atendimento já foi recebido.');
    if (!['scheduled', 'confirmed', 'completed'].includes(ap.status)) {
      throw new BlyError('BLY_INVALID_STATUS', 'Só é possível receber atendimentos marcados, confirmados ou concluídos.');
    }
    const session = await openSession(tx, db, c);
    if (!session) throw new BlyError('BLY_CASH_CLOSED', 'Abra o caixa antes de receber.');
    const services = ap.services as { id: string; name: string; priceCents: number }[];
    const [proSnap, ...svcSnaps] = await Promise.all([tx.get(db.doc(p.pro(ap.professionalUid))), ...services.map((s) => tx.get(db.doc(p.service(s.id))))]);
    const rules = proSnap.get('commission') as CommissionRules;
    const items: CheckoutItem[] = services.map((s, i) => ({
      serviceId: s.id, name: s.name, priceCents: s.priceCents,
      commissionPct: commissionPctFor(s.id, svcSnaps[i]!.get('commissionPct') as number | null | undefined, rules),
    }));
    const calc = computeCheckout(items, req.discountCents, req.payments);
    const date = await today(tx, db, c);
    const actorName = await nameOf(tx, db, c, actor.uid);
    const clientRef = db.doc(p.client(ap.clientId));
    const now = FieldValue.serverTimestamp();

    // ---- escritas
    const saleRef = db.collection(p.sales).doc();
    const txRef = db.collection(p.transactions).doc();
    tx.create(saleRef, {
      appointmentId: req.appointmentId, clientId: ap.clientId, clientName: ap.clientName,
      professionalUid: ap.professionalUid, professionalName: ap.professionalName, unitId: ap.unitId ?? null,
      date, items: calc.lines, subtotalCents: calc.subtotalCents, discountCents: calc.discountCents, totalCents: calc.totalCents,
      payments: calc.payments, status: 'paid', cashSessionId: session.id, transactionId: txRef.id, notes: (req.notes ?? '').slice(0, 300),
      createdAt: now, createdBy: actor.uid, createdByName: actorName, refundedAt: null, refundedBy: null, refundReason: null,
    });
    tx.create(txRef, {
      kind: 'income', category: 'servicos', source: 'sale', saleId: saleRef.id, payoutId: null,
      description: `Atendimento — ${ap.clientName}`, counterpart: ap.clientName, clientId: ap.clientId,
      amountCents: calc.totalCents, competenceDate: date, dueDate: date, status: 'paid', paidDate: date, paidAt: now,
      method: calc.payments.length === 1 ? calc.payments[0]!.method : 'multiple', payments: calc.payments, notes: '',
      createdAt: now, createdBy: actor.uid, updatedAt: now, updatedBy: actor.uid, cancelledAt: null, cancelReason: null,
    });
    for (const pay of calc.payments) {
      addMovement(tx, db, c, {
        sessionId: session.id, kind: 'sale', method: pay.method, amountCents: pay.amountCents,
        description: `Atendimento — ${ap.clientName}`, actor, actorName, saleId: saleRef.id,
      });
    }
    for (const l of calc.lines) {
      tx.create(db.collection(p.commissions).doc(), {
        professionalUid: ap.professionalUid, professionalName: ap.professionalName, saleId: saleRef.id, appointmentId: req.appointmentId,
        serviceId: l.serviceId, serviceName: l.name, clientName: ap.clientName, date, baseCents: l.netCents, pct: l.commissionPct,
        amountCents: l.commissionCents, status: 'open', payoutId: null, kind: 'sale', createdAt: now,
      });
    }
    if (ap.status !== 'completed') {
      tx.update(clientRef, {
        visitsCount: FieldValue.increment(1), lastVisitAt: ap.startAt, updatedAt: now, updatedBy: actor.uid,
        professionalUids: FieldValue.arrayUnion(ap.professionalUid),
      });
    }
    tx.update(apRef, {
      status: 'completed', ...(ap.status !== 'completed' ? { completedAt: now } : {}),
      saleId: saleRef.id, paymentStatus: 'paid', paidCents: calc.totalCents, updatedAt: now, updatedBy: actor.uid,
    });
    return { saleId: saleRef.id, totalCents: calc.totalCents };
  });
}

/** Estorno: preserva a venda (situação "estornada"), devolve o dinheiro no caixa e desfaz as comissões. */
export async function refundSale(db: Firestore, c: string, actor: Actor, saleId: string, reason: string) {
  need(actor, 'finance.manage');
  if (reason.trim().length < 3) throw new BlyError('BLY_INVALID', 'Informe o motivo do estorno.');
  return db.runTransaction(async (tx) => {
    const p = P(c);
    const saleRef = db.doc(`${p.sales}/${saleId}`);
    const sale = (await tx.get(saleRef)).data();
    if (!sale) throw new BlyError('BLY_NOT_FOUND', 'Venda não encontrada.');
    if (sale.status !== 'paid') throw new BlyError('BLY_INVALID_STATUS', 'Esta venda já foi estornada.');
    const payments = sale.payments as Payment[];
    const session = await openSession(tx, db, c);
    if (!session) throw new BlyError('BLY_CASH_CLOSED', 'Abra o caixa para registrar a devolução.');
    const comms = await tx.get(db.collection(p.commissions).where('saleId', '==', saleId));
    const apRef = sale.appointmentId ? db.doc(p.appointment(sale.appointmentId)) : null;
    const apSnap = apRef ? await tx.get(apRef) : null;
    const actorName = await nameOf(tx, db, c, actor.uid);
    const date = await today(tx, db, c);
    const now = FieldValue.serverTimestamp();
    const why = reason.trim().slice(0, 300);

    tx.update(saleRef, { status: 'refunded', refundedAt: now, refundedBy: actor.uid, refundReason: why });
    if (sale.transactionId) {
      tx.update(db.doc(`${p.transactions}/${sale.transactionId}`), {
        status: 'cancelled', cancelledAt: now, cancelReason: `Estorno: ${why}`, updatedAt: now, updatedBy: actor.uid,
      });
    }
    for (const pay of payments) {
      addMovement(tx, db, c, {
        sessionId: session.id, kind: 'refund', method: pay.method, amountCents: -pay.amountCents,
        description: `Estorno — ${sale.clientName}`, actor, actorName, saleId,
      });
    }
    for (const d of comms.docs) {
      if (d.get('kind') !== 'sale' || d.get('status') === 'cancelled') continue;
      if (d.get('status') === 'open') {
        tx.update(d.ref, { status: 'cancelled', cancelledAt: now });
      } else {
        // já fechada em um pagamento: lança um ajuste negativo para o próximo fechamento
        tx.create(db.collection(p.commissions).doc(), {
          ...d.data(), amountCents: -(d.get('amountCents') as number), baseCents: -(d.get('baseCents') as number),
          kind: 'reversal', reversalOf: d.id, status: 'open', payoutId: null, date, createdAt: now,
        });
      }
    }
    if (apRef && apSnap?.exists) tx.update(apRef, { paymentStatus: 'refunded', updatedAt: now, updatedBy: actor.uid });
    return { ok: true };
  });
}

// ============================================================= LANÇAMENTOS (contas a pagar e a receber)
export type TxInput = {
  kind: 'income' | 'expense'; category: string; description: string; amountCents: number; dueDate: string;
  competenceDate?: string; counterpart?: string; notes?: string;
};

function checkTx(i: TxInput) {
  if (i.kind !== 'income' && i.kind !== 'expense') throw new BlyError('BLY_INVALID', 'Tipo inválido.');
  checkCategory(i.kind, i.category);
  if (i.description.trim().length < 2) throw new BlyError('BLY_INVALID', 'Descreva o lançamento.');
  if (i.amountCents <= 0) throw new BlyError('BLY_INVALID', 'Informe um valor maior que zero.');
  if (!isDateStr(i.dueDate) || (i.competenceDate && !isDateStr(i.competenceDate))) throw new BlyError('BLY_INVALID', 'Data inválida.');
}

export async function saveTransaction(db: Firestore, c: string, actor: Actor, id: string | null, i: TxInput) {
  need(actor, 'finance.manage');
  checkTx(i);
  const now = FieldValue.serverTimestamp();
  const fields = {
    kind: i.kind, category: i.category, description: i.description.trim().slice(0, 160), amountCents: i.amountCents,
    dueDate: i.dueDate, competenceDate: i.competenceDate || i.dueDate,
    counterpart: (i.counterpart ?? '').trim().slice(0, 120), notes: (i.notes ?? '').slice(0, 500),
    updatedAt: now, updatedBy: actor.uid,
  };
  if (!id) {
    const ref = await db.collection(P(c).transactions).add({
      ...fields, source: 'manual', saleId: null, payoutId: null, clientId: null, status: 'pending', paidDate: null, paidAt: null,
      method: null, payments: null, createdAt: now, createdBy: actor.uid, cancelledAt: null, cancelReason: null,
    });
    return ref.id;
  }
  await db.runTransaction(async (tx) => {
    const ref = db.doc(`${P(c).transactions}/${id}`);
    const cur = (await tx.get(ref)).data();
    if (!cur) throw new BlyError('BLY_NOT_FOUND', 'Lançamento não encontrado.');
    if (cur.source !== 'manual' || cur.status !== 'pending') {
      throw new BlyError('BLY_INVALID_STATUS', 'Só é possível editar lançamentos manuais ainda em aberto.');
    }
    if (cur.kind !== i.kind) throw new BlyError('BLY_INVALID', 'O tipo do lançamento não pode mudar.');
    tx.update(ref, fields);
  });
  return id;
}

/** Baixa (pagamento/recebimento) de um lançamento em aberto. Em dinheiro, pode sair/entrar no caixa aberto. */
export async function settleTransaction(db: Firestore, c: string, actor: Actor, id: string, method: Method, paidDate: string, viaCash: boolean) {
  need(actor, 'finance.manage');
  if (!isDateStr(paidDate)) throw new BlyError('BLY_INVALID', 'Data inválida.');
  return db.runTransaction(async (tx) => {
    const ref = db.doc(`${P(c).transactions}/${id}`);
    const cur = (await tx.get(ref)).data();
    if (!cur) throw new BlyError('BLY_NOT_FOUND', 'Lançamento não encontrado.');
    if (cur.status !== 'pending') throw new BlyError('BLY_INVALID_STATUS', 'Este lançamento não está em aberto.');
    const useCash = viaCash && method === 'cash';
    const session = useCash ? await openSession(tx, db, c) : null;
    if (useCash && !session) throw new BlyError('BLY_CASH_CLOSED', 'Abra o caixa para movimentar dinheiro.');
    const payoutRef = cur.payoutId ? db.doc(`${P(c).payouts}/${cur.payoutId}`) : null;
    if (payoutRef) await tx.get(payoutRef);
    const actorName = await nameOf(tx, db, c, actor.uid);
    const now = FieldValue.serverTimestamp();
    tx.update(ref, { status: 'paid', paidDate, paidAt: now, method, updatedAt: now, updatedBy: actor.uid });
    if (session) {
      addMovement(tx, db, c, {
        sessionId: session.id, kind: 'bill', method: 'cash', amountCents: cur.kind === 'expense' ? -cur.amountCents : cur.amountCents,
        description: cur.description, actor, actorName, transactionId: id,
      });
    }
    if (payoutRef) tx.update(payoutRef, { status: 'paid', paidAt: now, paidDate, updatedAt: now, updatedBy: actor.uid });
    return { ok: true };
  });
}

/** Cancela um lançamento em aberto (fica no histórico). Cancelar o pagamento de comissões reabre as comissões. */
export async function cancelTransaction(db: Firestore, c: string, actor: Actor, id: string, reason: string) {
  need(actor, 'finance.manage');
  if (reason.trim().length < 3) throw new BlyError('BLY_INVALID', 'Informe o motivo.');
  return db.runTransaction(async (tx) => {
    const ref = db.doc(`${P(c).transactions}/${id}`);
    const cur = (await tx.get(ref)).data();
    if (!cur) throw new BlyError('BLY_NOT_FOUND', 'Lançamento não encontrado.');
    if (cur.status !== 'pending') throw new BlyError('BLY_INVALID_STATUS', 'Só lançamentos em aberto podem ser cancelados. Para vendas, use o estorno.');
    const comms = cur.payoutId ? await tx.get(db.collection(P(c).commissions).where('payoutId', '==', cur.payoutId)) : null;
    const now = FieldValue.serverTimestamp();
    tx.update(ref, { status: 'cancelled', cancelledAt: now, cancelReason: reason.trim().slice(0, 300), updatedAt: now, updatedBy: actor.uid });
    if (cur.payoutId) {
      tx.update(db.doc(`${P(c).payouts}/${cur.payoutId}`), { status: 'cancelled', updatedAt: now, updatedBy: actor.uid });
      comms!.docs.forEach((d) => tx.update(d.ref, { status: 'open', payoutId: null }));
    }
    return { ok: true };
  });
}

// ============================================================= COMISSÕES
/** Fecha as comissões em aberto de um profissional no período e gera a conta a pagar. */
export async function closeCommissions(db: Firestore, c: string, actor: Actor, professionalUid: string, from: string, to: string) {
  need(actor, 'commissions.manage');
  if (!isDateStr(from) || !isDateStr(to) || from > to) throw new BlyError('BLY_INVALID', 'Período inválido.');
  return db.runTransaction(async (tx) => {
    const p = P(c);
    const q = await tx.get(db.collection(p.commissions).where('professionalUid', '==', professionalUid).where('status', '==', 'open')
      .where('date', '>=', from).where('date', '<=', to).limit(400));
    if (q.empty) throw new BlyError('BLY_NOTHING', 'Não há comissões em aberto neste período.');
    const total = q.docs.reduce((a, d) => a + (d.get('amountCents') as number), 0);
    if (total <= 0) throw new BlyError('BLY_NOTHING', 'O saldo de comissões do período é zero ou negativo.');
    const name = (q.docs[0]!.get('professionalName') as string) || (await nameOf(tx, db, c, professionalUid));
    const date = await today(tx, db, c);
    const now = FieldValue.serverTimestamp();
    const payoutRef = db.collection(p.payouts).doc();
    const txRef = db.collection(p.transactions).doc();
    tx.create(payoutRef, {
      professionalUid, professionalName: name, from, to, totalCents: total, count: q.size, transactionId: txRef.id,
      status: 'pending', paidAt: null, paidDate: null, createdAt: now, createdBy: actor.uid, updatedAt: now, updatedBy: actor.uid,
    });
    tx.create(txRef, {
      kind: 'expense', category: 'comissoes', source: 'commission', saleId: null, payoutId: payoutRef.id, clientId: null,
      description: `Comissões de ${name} (${from} a ${to})`, counterpart: name, amountCents: total,
      competenceDate: to, dueDate: date, status: 'pending', paidDate: null, paidAt: null, method: null, payments: null, notes: '',
      createdAt: now, createdBy: actor.uid, updatedAt: now, updatedBy: actor.uid, cancelledAt: null, cancelReason: null,
    });
    q.docs.forEach((d) => tx.update(d.ref, { status: 'closed', payoutId: payoutRef.id }));
    return { payoutId: payoutRef.id, totalCents: total, count: q.size, transactionId: txRef.id };
  });
}

/** Percentual padrão e exceções por serviço de um profissional. */
export async function saveCommissionRules(db: Firestore, c: string, actor: Actor, uid: string, defaultPct: number | null, overrides: Record<string, number>) {
  need(actor, 'commissions.manage');
  const member = await db.doc(P(c).member(uid)).get();
  if (!member.exists) throw new BlyError('BLY_NOT_FOUND', 'Profissional não encontrado.');
  await db.doc(P(c).pro(uid)).set({
    commission: { defaultPct, overrides }, updatedAt: FieldValue.serverTimestamp(), updatedBy: actor.uid,
  }, { merge: true });
}
