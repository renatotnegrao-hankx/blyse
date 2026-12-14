/**
 * Integração do financeiro contra o emulador do Firestore: caixa, recebimento,
 * estorno, contas e comissões. Executar: npm run test:int
 */
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { initializeApp, getApps } from 'firebase-admin/app';
import { getFirestore, Timestamp, type Firestore } from 'firebase-admin/firestore';
import type { Actor } from '../src/booking';
import { BlyError } from '../src/domain';
import {
  cancelTransaction, cashAdjust, checkoutAppointment, closeCash, closeCommissions, openCash, refundSale, saveCommissionRules,
  saveTransaction, settleTransaction,
} from '../src/finance';

let db: Firestore;
const C = 'empresa-fin';
const OWNER: Actor = { uid: 'dona', role: 'owner', perms: [], status: 'active' };
const REC: Actor = { uid: 'rec', role: 'receptionist', perms: ['cash.operate', 'payments.receive'], status: 'active' };
const PRO: Actor = { uid: 'ana', role: 'professional', perms: ['commissions.view_own'], status: 'active' };
const col = (n: string) => db.collection(`companies/${C}/${n}`);
async function codeOf(p: Promise<unknown>) {
  try { await p; return 'OK'; } catch (e) { return e instanceof BlyError ? e.code : String(e); }
}
async function appointment(id: string, services = [{ id: 'corte', name: 'Corte', durationMin: 60, priceCents: 8000 }], status = 'scheduled') {
  await db.doc(`companies/${C}/appointments/${id}`).set({
    clientId: 'cli1', clientName: 'Cliente Um', professionalUid: 'ana', professionalName: 'Ana Teste', services,
    serviceIds: services.map((s) => s.id), status, date: '2030-01-07', startAt: Timestamp.fromMillis(Date.UTC(2030, 0, 7, 13)), unitId: null,
  });
}

beforeAll(() => {
  if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('Rode com o emulador: npm run test:int');
  if (!getApps().length) initializeApp({ projectId: 'demo-blyse' });
  db = getFirestore();
});

beforeEach(async () => {
  await fetch(`http://${process.env.FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/demo-blyse/databases/(default)/documents`, { method: 'DELETE' });
  const b = db.batch();
  b.set(db.doc(`companies/${C}`), { tradeName: 'Salão Fin', timezone: 'America/Sao_Paulo', status: 'active' });
  b.set(db.doc(`companies/${C}/members/ana`), { uid: 'ana', role: 'professional', status: 'active', displayName: 'Ana Teste', perms: [] });
  b.set(db.doc(`companies/${C}/members/rec`), { uid: 'rec', role: 'receptionist', status: 'active', displayName: 'Recepção', perms: [] });
  b.set(db.doc(`companies/${C}/members/dona`), { uid: 'dona', role: 'owner', status: 'active', displayName: 'Dona', perms: [] });
  b.set(db.doc(`companies/${C}/professionals/ana`), { active: true });
  b.set(db.doc(`companies/${C}/services/corte`), { name: 'Corte', priceCents: 8000, commissionPct: 40 });
  b.set(db.doc(`companies/${C}/services/color`), { name: 'Coloração', priceCents: 25000, commissionPct: null });
  b.set(db.doc(`companies/${C}/clients/cli1`), { name: 'Cliente Um', professionalUids: [], visitsCount: 0 });
  await b.commit();
});

describe('caixa', () => {
  it('abre um só por vez, registra sangria/suprimento e confere no fechamento', async () => {
    expect(await codeOf(openCash(db, C, PRO, 0))).toBe('BLY_FORBIDDEN');
    await openCash(db, C, REC, 10000);
    expect(await codeOf(openCash(db, C, REC, 0))).toBe('BLY_CASH_OPEN');
    await cashAdjust(db, C, REC, 'withdrawal', 3000, 'Troco para o banco');
    await cashAdjust(db, C, REC, 'deposit', 500, 'Reforço de moedas');
    const r = await closeCash(db, C, REC, 7000);
    expect(r).toMatchObject({ expectedCashCents: 7500, countedCents: 7000, differenceCents: -500 });
    expect(await codeOf(cashAdjust(db, C, REC, 'deposit', 100, 'Depois de fechar'))).toBe('BLY_CASH_CLOSED');
  });

  it('aberturas simultâneas: só uma entra', async () => {
    const results = await Promise.all(Array.from({ length: 5 }, () => codeOf(openCash(db, C, REC, 0))));
    expect(results.filter((r) => r === 'OK')).toHaveLength(1);
    expect((await col('cashSessions').where('status', '==', 'open').get()).size).toBe(1);
  });
});

describe('recebimento do atendimento', () => {
  it('exige caixa aberto; gera venda, receita, comissão e conclui o atendimento', async () => {
    await appointment('a1', [
      { id: 'corte', name: 'Corte', durationMin: 60, priceCents: 8000 },
      { id: 'color', name: 'Coloração', durationMin: 90, priceCents: 25000 },
    ]);
    await saveCommissionRules(db, C, OWNER, 'ana', 30, { color: 50 });
    const req = { appointmentId: 'a1', discountCents: 3300, payments: [{ method: 'cash' as const, amountCents: 9700 }, { method: 'pix' as const, amountCents: 20000 }] };
    expect(await codeOf(checkoutAppointment(db, C, REC, req))).toBe('BLY_CASH_CLOSED');
    await openCash(db, C, REC, 0);
    expect(await codeOf(checkoutAppointment(db, C, PRO, req))).toBe('BLY_FORBIDDEN');
    const { saleId, totalCents } = await checkoutAppointment(db, C, REC, req);
    expect(totalCents).toBe(29700);
    const ap = (await db.doc(`companies/${C}/appointments/a1`).get()).data()!;
    expect(ap).toMatchObject({ status: 'completed', paymentStatus: 'paid', saleId });
    expect((await db.doc(`companies/${C}/clients/cli1`).get()).get('visitsCount')).toBe(1);
    const comms = (await col('commissions').get()).docs.map((d) => d.data()).sort((a, b) => a.serviceId.localeCompare(b.serviceId));
    expect(comms.map((c) => [c.serviceId, c.pct, c.baseCents, c.amountCents])).toEqual([['color', 50, 22500, 11250], ['corte', 40, 7200, 2880]]);
    const tx = (await col('transactions').get()).docs.map((d) => d.data());
    expect(tx).toHaveLength(1);
    expect(tx[0]).toMatchObject({ kind: 'income', status: 'paid', amountCents: 29700, method: 'multiple' });
    expect(await codeOf(checkoutAppointment(db, C, REC, req))).toBe('BLY_ALREADY_PAID');
    expect((await closeCash(db, C, REC, 9700)).totals).toEqual({ cash: 9700, pix: 20000 });
  });

  it('recusa atendimento cancelado e soma de pagamentos errada', async () => {
    await openCash(db, C, REC, 0);
    await appointment('a2', undefined, 'cancelled');
    expect(await codeOf(checkoutAppointment(db, C, REC, { appointmentId: 'a2', discountCents: 0, payments: [{ method: 'pix', amountCents: 8000 }] }))).toBe('BLY_INVALID_STATUS');
    await appointment('a3');
    expect(await codeOf(checkoutAppointment(db, C, REC, { appointmentId: 'a3', discountCents: 0, payments: [{ method: 'pix', amountCents: 7999 }] }))).toBe('BLY_PAYMENT_MISMATCH');
    expect((await col('sales').get()).size).toBe(0);
  });

  it('dois recebimentos simultâneos do mesmo atendimento: só um entra', async () => {
    await openCash(db, C, REC, 0);
    await appointment('a4');
    const req = { appointmentId: 'a4', discountCents: 0, payments: [{ method: 'pix' as const, amountCents: 8000 }] };
    const results = await Promise.all(Array.from({ length: 4 }, () => codeOf(checkoutAppointment(db, C, REC, req))));
    expect(results.filter((r) => r === 'OK')).toHaveLength(1);
    expect((await col('sales').get()).size).toBe(1);
  });
});

describe('estorno', () => {
  it('preserva a venda, devolve no caixa e cancela comissões abertas', async () => {
    await openCash(db, C, REC, 0);
    await appointment('a1');
    const { saleId } = await checkoutAppointment(db, C, REC, { appointmentId: 'a1', discountCents: 0, payments: [{ method: 'cash', amountCents: 8000 }] });
    expect(await codeOf(refundSale(db, C, REC, saleId, 'Cliente insatisfeita'))).toBe('BLY_FORBIDDEN');
    await refundSale(db, C, OWNER, saleId, 'Cliente insatisfeita');
    expect((await db.doc(`companies/${C}/sales/${saleId}`).get()).get('status')).toBe('refunded');
    expect((await col('transactions').get()).docs[0]!.get('status')).toBe('cancelled');
    expect((await col('commissions').get()).docs.map((d) => d.get('status'))).toEqual(['cancelled']);
    expect((await closeCash(db, C, REC, 0)).expectedCashCents).toBe(0);
    expect(await codeOf(refundSale(db, C, OWNER, saleId, 'De novo'))).toBe('BLY_INVALID_STATUS');
  });

  it('comissão já fechada vira ajuste negativo no próximo período', async () => {
    await openCash(db, C, REC, 0);
    await appointment('a1');
    const { saleId } = await checkoutAppointment(db, C, REC, { appointmentId: 'a1', discountCents: 0, payments: [{ method: 'pix', amountCents: 8000 }] });
    await closeCommissions(db, C, OWNER, 'ana', '2000-01-01', '2100-01-01');
    await refundSale(db, C, OWNER, saleId, 'Erro de cobrança');
    const open = (await col('commissions').where('status', '==', 'open').get()).docs;
    expect(open.map((d) => d.get('amountCents'))).toEqual([-3200]);
  });
});

describe('contas e comissões', () => {
  it('conta a pagar: cria, edita, paga pelo caixa e não edita depois de paga', async () => {
    expect(await codeOf(saveTransaction(db, C, REC, null, { kind: 'expense', category: 'aluguel', description: 'Aluguel', amountCents: 150000, dueDate: '2030-01-10' }))).toBe('BLY_FORBIDDEN');
    expect(await codeOf(saveTransaction(db, C, OWNER, null, { kind: 'expense', category: 'inventada', description: 'X', amountCents: 1, dueDate: '2030-01-10' }))).toBe('BLY_INVALID');
    const id = await saveTransaction(db, C, OWNER, null, { kind: 'expense', category: 'energia_agua', description: 'Luz', amountCents: 20000, dueDate: '2030-01-10' });
    await saveTransaction(db, C, OWNER, id, { kind: 'expense', category: 'energia_agua', description: 'Luz de janeiro', amountCents: 21000, dueDate: '2030-01-10' });
    expect(await codeOf(settleTransaction(db, C, OWNER, id, 'cash', '2030-01-10', true))).toBe('BLY_CASH_CLOSED');
    await openCash(db, C, REC, 50000);
    await settleTransaction(db, C, OWNER, id, 'cash', '2030-01-10', true);
    expect((await closeCash(db, C, REC, 29000)).expectedCashCents).toBe(29000);
    expect(await codeOf(saveTransaction(db, C, OWNER, id, { kind: 'expense', category: 'energia_agua', description: 'Luz', amountCents: 1, dueDate: '2030-01-10' }))).toBe('BLY_INVALID_STATUS');
    expect(await codeOf(cancelTransaction(db, C, OWNER, id, 'Lançado errado'))).toBe('BLY_INVALID_STATUS');
  });

  it('fechamento de comissões gera conta a pagar; cancelar reabre; pagar quita o fechamento', async () => {
    await openCash(db, C, REC, 0);
    await appointment('a1');
    await checkoutAppointment(db, C, REC, { appointmentId: 'a1', discountCents: 0, payments: [{ method: 'pix', amountCents: 8000 }] });
    expect(await codeOf(closeCommissions(db, C, PRO, 'ana', '2000-01-01', '2100-01-01'))).toBe('BLY_FORBIDDEN');
    const p1 = await closeCommissions(db, C, OWNER, 'ana', '2000-01-01', '2100-01-01');
    expect(p1).toMatchObject({ totalCents: 3200, count: 1 });
    expect(await codeOf(closeCommissions(db, C, OWNER, 'ana', '2000-01-01', '2100-01-01'))).toBe('BLY_NOTHING');
    await cancelTransaction(db, C, OWNER, p1.transactionId, 'Valor conferido errado');
    expect((await col('commissions').get()).docs[0]!.get('status')).toBe('open');
    const p2 = await closeCommissions(db, C, OWNER, 'ana', '2000-01-01', '2100-01-01');
    await settleTransaction(db, C, OWNER, p2.transactionId, 'pix', '2030-01-31', false);
    expect((await db.doc(`companies/${C}/commissionPayouts/${p2.payoutId}`).get()).get('status')).toBe('paid');
  });
});
