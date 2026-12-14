/**
 * Integração da agenda contra o emulador do Firestore: conflitos, concorrência,
 * bloqueios, séries, reagendamento e situação. Executar: npm run test:int
 */
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { initializeApp, getApps } from 'firebase-admin/app';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import {
  availability, createAppointments, createTimeOff, rescheduleAppointment, setAppointmentStatus, type Actor, type BookingRequest,
} from '../src/booking';
import { BlyError } from '../src/domain';

let db: Firestore;
const C = 'empresa-teste';
const MON = '2030-01-07'; // segunda-feira
const OWNER: Actor = { uid: 'dona', role: 'owner', perms: [], status: 'active' };
const PRO_ACTOR: Actor = { uid: 'ana', role: 'professional', perms: ['agenda.view_own', 'agenda.manage_own'], status: 'active' };

const base = (o: Partial<BookingRequest> = {}): BookingRequest => ({
  professionalUid: 'ana', serviceIds: ['corte'], clientId: 'cli1', date: MON, time: '10:00', source: 'staff', ...o,
});
async function codeOf(p: Promise<unknown>) {
  try { await p; return 'OK'; } catch (e) { return e instanceof BlyError ? e.code : String(e); }
}

beforeAll(() => {
  if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('Rode com o emulador: npm run test:int');
  if (!getApps().length) initializeApp({ projectId: 'demo-blyse' });
  db = getFirestore();
});

beforeEach(async () => {
  await fetch(`http://${process.env.FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/demo-blyse/databases/(default)/documents`, { method: 'DELETE' });
  const week = { '1': [{ start: '09:00', end: '18:00' }], '2': [{ start: '09:00', end: '18:00' }] };
  const b = db.batch();
  b.set(db.doc(`companies/${C}`), { tradeName: 'Salão Teste', timezone: 'America/Sao_Paulo', businessHours: week, status: 'active' });
  b.set(db.doc(`companies/${C}/members/ana`), { uid: 'ana', role: 'professional', status: 'active', isProfessional: true, displayName: 'Ana Teste', perms: [] });
  b.set(db.doc(`companies/${C}/members/bia`), { uid: 'bia', role: 'professional', status: 'active', isProfessional: true, displayName: 'Bia Teste', perms: [] });
  b.set(db.doc(`companies/${C}/members/rec`), { uid: 'rec', role: 'receptionist', status: 'active', isProfessional: false, displayName: 'Recepção', perms: [] });
  b.set(db.doc(`companies/${C}/professionals/ana`), { workingHours: { '1': [{ start: '09:00', end: '12:00' }, { start: '13:00', end: '18:00' }] }, active: true });
  b.set(db.doc(`companies/${C}/services/corte`), { name: 'Corte', durationMin: 60, bufferMin: 0, priceCents: 8000, professionalUids: [], active: true, onlineBooking: true });
  b.set(db.doc(`companies/${C}/services/color`), { name: 'Coloração', durationMin: 90, bufferMin: 30, priceCents: 25000, professionalUids: ['ana'], active: true, onlineBooking: true });
  b.set(db.doc(`companies/${C}/services/off`), { name: 'Desativado', durationMin: 30, bufferMin: 0, priceCents: 1000, professionalUids: [], active: false, onlineBooking: false });
  b.set(db.doc(`companies/${C}/clients/cli1`), { name: 'Cliente Um', phone: '11999990001', active: true, professionalUids: [], visitsCount: 0 });
  await b.commit();
});

describe('criação e conflitos', () => {
  it('marca dentro do horário e recusa sobreposição', async () => {
    const [id] = await createAppointments(db, C, 'dona', base());
    const a = (await db.doc(`companies/${C}/appointments/${id}`).get()).data()!;
    expect(a).toMatchObject({ status: 'scheduled', durationMin: 60, priceCents: 8000, clientName: 'Cliente Um', professionalName: 'Ana Teste' });
    expect(await codeOf(createAppointments(db, C, 'dona', base({ time: '10:30' })))).toBe('BLY_CONFLICT');
    expect(await codeOf(createAppointments(db, C, 'dona', base({ time: '11:00' })))).toBe('OK'); // encosta, não sobrepõe
  });

  it('10 marcações simultâneas no mesmo horário: só 1 entra', async () => {
    const results = await Promise.all(Array.from({ length: 10 }, () => codeOf(createAppointments(db, C, 'dona', base()))));
    expect(results.filter((r) => r === 'OK')).toHaveLength(1);
    // as demais falham por conflito (ou por disputa da transação) — nunca gravam
    const all = await db.collection(`companies/${C}/appointments`).get();
    expect(all.size).toBe(1);
  });

  it('profissionais diferentes no mesmo horário não conflitam', async () => {
    await createAppointments(db, C, 'dona', base());
    expect(await codeOf(createAppointments(db, C, 'dona', base({ professionalUid: 'bia' })))).toBe('OK');
  });

  it('intervalo entre procedimentos ocupa a agenda', async () => {
    await createAppointments(db, C, 'dona', base({ serviceIds: ['color'], time: '09:00' })); // 09:00–10:30 + 30 min = 11:00
    expect(await codeOf(createAppointments(db, C, 'dona', base({ time: '10:30' })))).toBe('BLY_CONFLICT');
    expect(await codeOf(createAppointments(db, C, 'dona', base({ time: '11:00' })))).toBe('OK');
  });

  it('fora do horário só como encaixe (e o encaixe também não sobrepõe)', async () => {
    expect(await codeOf(createAppointments(db, C, 'dona', base({ time: '12:00' })))).toBe('BLY_OUTSIDE_HOURS'); // almoço
    expect(await codeOf(createAppointments(db, C, 'dona', base({ time: '12:00', squeeze: true })))).toBe('OK');
    expect(await codeOf(createAppointments(db, C, 'dona', base({ time: '12:30', squeeze: true })))).toBe('BLY_CONFLICT');
  });

  it('valida serviço, profissional e cliente', async () => {
    expect(await codeOf(createAppointments(db, C, 'dona', base({ serviceIds: ['off'] })))).toBe('BLY_UNAVAILABLE');
    expect(await codeOf(createAppointments(db, C, 'dona', base({ serviceIds: ['color'], professionalUid: 'bia' })))).toBe('BLY_UNAVAILABLE');
    expect(await codeOf(createAppointments(db, C, 'dona', base({ professionalUid: 'rec' })))).toBe('BLY_UNAVAILABLE');
    expect(await codeOf(createAppointments(db, C, 'dona', base({ clientId: 'nao-existe' })))).toBe('BLY_NOT_FOUND');
    expect(await codeOf(createAppointments(db, C, 'dona', base({ time: '10:07' })))).toBe('BLY_INVALID');
  });
});

describe('séries, bloqueios e situação', () => {
  it('série semanal é tudo ou nada', async () => {
    await createAppointments(db, C, 'dona', base({ date: '2030-01-21' }));
    expect(await codeOf(createAppointments(db, C, 'dona', base({ recurrence: { freq: 'weekly', count: 4 } })))).toBe('BLY_CONFLICT');
    expect((await db.collection(`companies/${C}/appointments`).get()).size).toBe(1);
    const ids = await createAppointments(db, C, 'dona', base({ time: '14:00', recurrence: { freq: 'weekly', count: 4 } }));
    expect(ids).toHaveLength(4);
  });

  it('férias não podem cobrir atendimentos; bloqueio impede marcar', async () => {
    await createAppointments(db, C, 'dona', base());
    expect(await codeOf(createTimeOff(db, C, 'dona', { professionalUid: 'ana', kind: 'vacation', startDate: MON, endDate: '2030-01-10' }))).toBe('BLY_CONFLICT');
    await createTimeOff(db, C, 'dona', { professionalUid: 'ana', kind: 'block', startDate: MON, startTime: '15:00', endTime: '16:00' });
    expect(await codeOf(createAppointments(db, C, 'dona', base({ time: '15:30' })))).toBe('BLY_CONFLICT');
    expect(await codeOf(createAppointments(db, C, 'dona', base({ time: '16:00' })))).toBe('OK');
    await createTimeOff(db, C, 'dona', { professionalUid: 'ana', kind: 'day_off', startDate: '2030-01-14' });
    expect(await codeOf(createAppointments(db, C, 'dona', base({ date: '2030-01-14' })))).toBe('BLY_CONFLICT');
  });

  it('cancelar preserva o registro e libera o horário', async () => {
    const [id] = await createAppointments(db, C, 'dona', base());
    await setAppointmentStatus(db, C, OWNER, id!, 'cancelled', 'Cliente pediu');
    const a = (await db.doc(`companies/${C}/appointments/${id}`).get()).data()!;
    expect(a.status).toBe('cancelled');
    expect(a.cancelReason).toBe('Cliente pediu');
    expect(await codeOf(createAppointments(db, C, 'dona', base()))).toBe('OK');
    expect(await codeOf(setAppointmentStatus(db, C, OWNER, id!, 'scheduled'))).toBe('BLY_INVALID_STATUS');
  });

  it('concluir atualiza o histórico do cliente', async () => {
    const [id] = await createAppointments(db, C, 'dona', base());
    await setAppointmentStatus(db, C, OWNER, id!, 'completed');
    const c = (await db.doc(`companies/${C}/clients/cli1`).get()).data()!;
    expect(c.visitsCount).toBe(1);
    expect(c.professionalUids).toContain('ana');
  });

  it('profissional só mexe na própria agenda', async () => {
    const [idBia] = await createAppointments(db, C, 'dona', base({ professionalUid: 'bia' }));
    expect(await codeOf(setAppointmentStatus(db, C, PRO_ACTOR, idBia!, 'confirmed'))).toBe('BLY_FORBIDDEN');
    const [idAna] = await createAppointments(db, C, 'dona', base({ time: '14:00' }));
    expect(await codeOf(setAppointmentStatus(db, C, PRO_ACTOR, idAna!, 'confirmed'))).toBe('OK');
  });
});

describe('reagendamento e disponibilidade', () => {
  it('reagenda para horário livre e recusa ocupado', async () => {
    const [a1] = await createAppointments(db, C, 'dona', base());
    await createAppointments(db, C, 'dona', base({ time: '14:00' }));
    expect(await codeOf(rescheduleAppointment(db, C, OWNER, a1!, { date: MON, time: '14:30' }))).toBe('BLY_CONFLICT');
    expect(await codeOf(rescheduleAppointment(db, C, OWNER, a1!, { date: MON, time: '10:30' }))).toBe('OK'); // sobre si mesmo
    const a = (await db.doc(`companies/${C}/appointments/${a1}`).get()).data()!;
    expect(a.startMin).toBe(630);
    expect(a.rescheduledFrom).toMatchObject({ startMin: 600 });
  });

  it('disponibilidade considera horário, almoço, atendimentos e bloqueios', async () => {
    await createAppointments(db, C, 'dona', base({ time: '10:00' }));
    await createTimeOff(db, C, 'dona', { professionalUid: 'ana', kind: 'block', startDate: MON, startTime: '15:00', endTime: '18:00' });
    const r = await availability(db, C, { professionalUid: 'ana', serviceIds: ['corte'], date: MON, stepMin: 60 });
    expect(r.slots).toEqual(['09:00', '11:00', '13:00', '14:00']);
  });
});
