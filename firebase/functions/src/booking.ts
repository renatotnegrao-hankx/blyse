/**
 * Núcleo da agenda: disponibilidade, criação, reagendamento, status e bloqueios.
 *
 * Garantia contra conflitos (regra 6): toda escrita que ocupa a agenda de um
 * profissional em um dia lê e grava o documento-trava `agendaLocks/{uid}_{data}`
 * dentro da transação. Duas marcações no mesmo dia/profissional são serializadas
 * e a segunda enxerga a primeira antes de gravar.
 */
import { FieldValue, Timestamp, type Firestore, type Transaction, type DocumentReference } from 'firebase-admin/firestore';
import type { Role } from './catalog.generated';
import { BlyError, hasPerm } from './domain';
import {
  DEFAULT_TZ, GRID_MIN, addDays, addMonths, dayRange, fmtMin, freeSlots, isDateStr, localToUtc, overlaps, toMin,
  utcToLocal, within, workIntervals, type Interval, type WeekHours,
} from './time';

export const ACTIVE_STATUSES = ['scheduled', 'confirmed', 'completed'] as const;
export type AppointmentStatus = 'scheduled' | 'confirmed' | 'completed' | 'cancelled' | 'no_show';

const TRANSITIONS: Record<AppointmentStatus, AppointmentStatus[]> = {
  scheduled: ['confirmed', 'completed', 'cancelled', 'no_show'],
  confirmed: ['scheduled', 'completed', 'cancelled', 'no_show'],
  completed: [],
  cancelled: [],
  no_show: ['scheduled'], // falta marcada por engano pode ser desfeita
};

export function checkTransition(from: AppointmentStatus, to: AppointmentStatus) {
  if (!TRANSITIONS[from]?.includes(to)) {
    throw new BlyError('BLY_INVALID_STATUS', 'Esta mudança de situação não é permitida para o atendimento.');
  }
}

export type Actor = { uid: string; role: Role; perms: string[]; status: string };

/** Quem pode mexer na agenda de qual profissional. */
export function canManageAgendaOf(actor: Actor, professionalUid: string) {
  return hasPerm(actor, 'agenda.manage') || (actor.uid === professionalUid && hasPerm(actor, 'agenda.manage_own'));
}
export function canViewAgendaOf(actor: Actor, professionalUid: string) {
  return hasPerm(actor, 'agenda.view_all') || (actor.uid === professionalUid && hasPerm(actor, 'agenda.view_own'));
}

export type ServiceDoc = {
  name: string; durationMin: number; bufferMin: number; priceCents: number; professionalUids: string[];
  active: boolean; onlineBooking: boolean; categoryId?: string | null;
};
type ProSettings = { workingHours?: WeekHours; active?: boolean; acceptsOnline?: boolean };
type CompanyDoc = { timezone?: string; businessHours?: WeekHours; onlineBooking?: OnlineSettings; tradeName: string; status?: string };
export type OnlineSettings = { enabled?: boolean; minAdvanceMin?: number; maxDaysAhead?: number; stepMin?: number };

export type BookingRequest = {
  professionalUid: string; serviceIds: string[]; clientId: string; date: string; time: string; notes?: string;
  unitId?: string | null; squeeze?: boolean; recurrence?: { freq: 'weekly' | 'biweekly' | 'monthly'; count: number } | null;
  source: 'staff' | 'online';
};

const paths = (c: string) => ({
  company: `companies/${c}`,
  member: (uid: string) => `companies/${c}/members/${uid}`,
  pro: (uid: string) => `companies/${c}/professionals/${uid}`,
  service: (id: string) => `companies/${c}/services/${id}`,
  client: (id: string) => `companies/${c}/clients/${id}`,
  appointments: `companies/${c}/appointments`,
  timeOff: `companies/${c}/timeOff`,
  lock: (uid: string, date: string) => `companies/${c}/agendaLocks/${uid}_${date}`,
});

/** Dados estáveis da marcação (fora da transação). */
export async function loadContext(db: Firestore, companyId: string, professionalUid: string, serviceIds: string[]) {
  const p = paths(companyId);
  if (!Array.isArray(serviceIds) || serviceIds.length === 0 || serviceIds.length > 6) {
    throw new BlyError('BLY_INVALID', 'Escolha de 1 a 6 serviços.');
  }
  const [companySnap, memberSnap, proSnap, ...serviceSnaps] = await Promise.all([
    db.doc(p.company).get(), db.doc(p.member(professionalUid)).get(), db.doc(p.pro(professionalUid)).get(),
    ...serviceIds.map((id) => db.doc(p.service(id)).get()),
  ]);
  if (!companySnap.exists) throw new BlyError('BLY_NOT_FOUND', 'Empresa não encontrada.');
  const company = companySnap.data() as CompanyDoc;
  const member = memberSnap.data();
  if (!member || member.status !== 'active' || !member.isProfessional) {
    throw new BlyError('BLY_UNAVAILABLE', 'Este profissional não está disponível para atendimentos.');
  }
  const pro = (proSnap.data() ?? {}) as ProSettings;
  if (pro.active === false) throw new BlyError('BLY_UNAVAILABLE', 'Este profissional está fora da agenda.');
  const services = serviceSnaps.map((s) => {
    const d = s.data() as ServiceDoc | undefined;
    if (!d || !d.active) throw new BlyError('BLY_UNAVAILABLE', 'Um dos serviços não está disponível.');
    if (d.professionalUids?.length && !d.professionalUids.includes(professionalUid)) {
      throw new BlyError('BLY_UNAVAILABLE', `${member.displayName} não realiza o serviço "${d.name}".`);
    }
    return { id: s.id, ...d };
  });
  const durationMin = services.reduce((a, s) => a + s.durationMin, 0);
  const bufferMin = services[services.length - 1]!.bufferMin ?? 0;
  return {
    tz: company.timezone || DEFAULT_TZ,
    company,
    professionalName: String(member.displayName ?? ''),
    pro,
    services,
    durationMin,
    blockMin: durationMin + bufferMin,
    priceCents: services.reduce((a, s) => a + s.priceCents, 0),
  };
}
export type BookingContext = Awaited<ReturnType<typeof loadContext>>;

/** Ocupações do dia (atendimentos ativos + bloqueios), lidas dentro da transação. */
async function busyOfDay(tx: Transaction, db: Firestore, companyId: string, professionalUid: string, date: string, tz: string, excludeId?: string) {
  const p = paths(companyId);
  const range = dayRange(date, tz);
  const [appts, offs] = await Promise.all([
    tx.get(db.collection(p.appointments).where('professionalUid', '==', professionalUid).where('date', '==', date)),
    tx.get(db.collection(p.timeOff).where('professionalUid', '==', professionalUid).where('endAt', '>', Timestamp.fromMillis(range.start))),
  ]);
  const busy: Interval[] = [];
  for (const a of appts.docs) {
    if (a.id === excludeId) continue;
    const d = a.data();
    if (!(ACTIVE_STATUSES as readonly string[]).includes(d.status)) continue;
    busy.push({ start: (d.startAt as Timestamp).toMillis(), end: (d.blockedUntil as Timestamp).toMillis() });
  }
  for (const o of offs.docs) {
    const d = o.data();
    const iv = { start: (d.startAt as Timestamp).toMillis(), end: (d.endAt as Timestamp).toMillis() };
    if (overlaps(iv, range)) busy.push(iv);
  }
  return busy;
}

/** Datas de uma série recorrente (máx. 12). */
export function seriesDates(date: string, rec: BookingRequest['recurrence']): string[] {
  if (!rec) return [date];
  const count = Math.min(Math.max(Math.trunc(rec.count) || 1, 1), 12);
  const out: string[] = [];
  for (let i = 0; out.length < count && i < 24; i++) {
    const d = rec.freq === 'weekly' ? addDays(date, 7 * i) : rec.freq === 'biweekly' ? addDays(date, 14 * i) : addMonths(date, i);
    if (d) out.push(d);
  }
  return out;
}

function parseTime(time: string) {
  const min = toMin(time);
  if (min % GRID_MIN !== 0) throw new BlyError('BLY_INVALID', `O horário precisa ser múltiplo de ${GRID_MIN} minutos.`);
  return min;
}

/**
 * Cria um atendimento (ou uma série recorrente, tudo ou nada).
 * Retorna os ids criados.
 */
export async function createAppointments(db: Firestore, companyId: string, actorUid: string, req: BookingRequest, nowMs = Date.now()) {
  if (!isDateStr(req.date)) throw new BlyError('BLY_INVALID', 'Data inválida.');
  const startMin = parseTime(req.time);
  const ctx = await loadContext(db, companyId, req.professionalUid, req.serviceIds);
  if (startMin + ctx.durationMin > 24 * 60) throw new BlyError('BLY_INVALID', 'O atendimento precisa terminar no mesmo dia.');
  const p = paths(companyId);
  const dates = seriesDates(req.date, req.recurrence ?? null);
  const seriesId = dates.length > 1 ? db.collection(p.appointments).doc().id : null;
  const clientRef = db.doc(p.client(req.clientId));

  return db.runTransaction(async (tx) => {
    // ---- leituras (todas antes de qualquer escrita)
    const clientSnap = await tx.get(clientRef);
    if (!clientSnap.exists || clientSnap.get('active') === false) throw new BlyError('BLY_NOT_FOUND', 'Cliente não encontrado.');
    const lockRefs = dates.map((d) => db.doc(p.lock(req.professionalUid, d)));
    await Promise.all(lockRefs.map((r) => tx.get(r)));
    const conflicts: string[] = [];
    const plans: Array<{ date: string; start: number; end: number; blocked: number }> = [];
    for (const date of dates) {
      const start = localToUtc(date, startMin, ctx.tz);
      const svc: Interval = { start, end: start + ctx.durationMin * 60_000 };
      const block: Interval = { start, end: start + ctx.blockMin * 60_000 };
      if (req.source === 'online' && start < nowMs) throw new BlyError('BLY_INVALID', 'Este horário já passou.');
      const work = workIntervals(date, ctx.company.businessHours ?? {}, ctx.pro.workingHours, ctx.tz);
      if (!req.squeeze && !within(svc, work)) {
        if (dates.length === 1) throw new BlyError('BLY_OUTSIDE_HOURS', 'Fora do horário de atendimento do profissional. Use "encaixe" para marcar mesmo assim.');
        conflicts.push(date);
        continue;
      }
      const busy = await busyOfDay(tx, db, companyId, req.professionalUid, date, ctx.tz);
      if (busy.some((b) => overlaps(block, b))) {
        conflicts.push(date);
        continue;
      }
      plans.push({ date, start, end: svc.end, blocked: block.end });
    }
    if (conflicts.length) {
      const list = conflicts.map((d) => d.split('-').reverse().join('/')).join(', ');
      throw new BlyError('BLY_CONFLICT', dates.length === 1
        ? 'Horário indisponível: já existe atendimento ou bloqueio neste período.'
        : `Não foi possível marcar a série. Datas indisponíveis: ${list}.`);
    }

    // ---- escritas
    const client = clientSnap.data()!;
    const now = FieldValue.serverTimestamp();
    const ids: string[] = [];
    plans.forEach((plan, i) => {
      const ref = db.collection(p.appointments).doc();
      ids.push(ref.id);
      tx.create(ref, {
        clientId: req.clientId, clientName: client.name, clientPhone: client.phone ?? null,
        professionalUid: req.professionalUid, professionalName: ctx.professionalName,
        serviceIds: ctx.services.map((s) => s.id),
        services: ctx.services.map((s) => ({ id: s.id, name: s.name, durationMin: s.durationMin, priceCents: s.priceCents })),
        unitId: req.unitId ?? null, date: plan.date, startMin, endMin: startMin + ctx.durationMin,
        startAt: Timestamp.fromMillis(plan.start), endAt: Timestamp.fromMillis(plan.end), blockedUntil: Timestamp.fromMillis(plan.blocked),
        durationMin: ctx.durationMin, priceCents: ctx.priceCents, status: 'scheduled', source: req.source,
        notes: (req.notes ?? '').slice(0, 500), isSqueeze: Boolean(req.squeeze), seriesId, seriesIndex: seriesId ? i + 1 : null,
        createdAt: now, createdBy: actorUid, updatedAt: now, updatedBy: actorUid,
      });
      tx.set(lockRefs[dates.indexOf(plan.date)]!, { updatedAt: now, count: FieldValue.increment(1) }, { merge: true });
    });
    tx.update(clientRef, { professionalUids: FieldValue.arrayUnion(req.professionalUid), updatedAt: now, updatedBy: actorUid });
    return ids;
  });
}

/** Reagenda (data, hora e/ou profissional), mantendo o mesmo atendimento e o histórico. */
export async function rescheduleAppointment(db: Firestore, companyId: string, actor: Actor, id: string, change: { date: string; time: string; professionalUid?: string; squeeze?: boolean; serviceIds?: string[]; notes?: string }) {
  const p = paths(companyId);
  const ref = db.doc(`${p.appointments}/${id}`);
  const current = (await ref.get()).data();
  if (!current) throw new BlyError('BLY_NOT_FOUND', 'Atendimento não encontrado.');
  const professionalUid = change.professionalUid || (current.professionalUid as string);
  if (!canManageAgendaOf(actor, current.professionalUid) || !canManageAgendaOf(actor, professionalUid)) {
    throw new BlyError('BLY_FORBIDDEN', 'Você não pode alterar esta agenda.');
  }
  if (!isDateStr(change.date)) throw new BlyError('BLY_INVALID', 'Data inválida.');
  const startMin = parseTime(change.time);
  const ctx = await loadContext(db, companyId, professionalUid, change.serviceIds?.length ? change.serviceIds : (current.serviceIds as string[]));
  if (startMin + ctx.durationMin > 24 * 60) throw new BlyError('BLY_INVALID', 'O atendimento precisa terminar no mesmo dia.');

  await db.runTransaction(async (tx) => {
    const fresh = (await tx.get(ref)).data()!;
    if (!['scheduled', 'confirmed'].includes(fresh.status)) throw new BlyError('BLY_INVALID_STATUS', 'Só é possível alterar atendimentos marcados ou confirmados.');
    const newLock = db.doc(p.lock(professionalUid, change.date));
    const oldLock = db.doc(p.lock(fresh.professionalUid, fresh.date));
    await tx.get(newLock);
    await tx.get(oldLock);
    const start = localToUtc(change.date, startMin, ctx.tz);
    const svc = { start, end: start + ctx.durationMin * 60_000 };
    const block = { start, end: start + ctx.blockMin * 60_000 };
    const work = workIntervals(change.date, ctx.company.businessHours ?? {}, ctx.pro.workingHours, ctx.tz);
    if (!change.squeeze && !within(svc, work)) throw new BlyError('BLY_OUTSIDE_HOURS', 'Fora do horário de atendimento do profissional. Use "encaixe" para marcar mesmo assim.');
    const busy = await busyOfDay(tx, db, companyId, professionalUid, change.date, ctx.tz, id);
    if (busy.some((b) => overlaps(block, b))) throw new BlyError('BLY_CONFLICT', 'Horário indisponível: já existe atendimento ou bloqueio neste período.');
    const now = FieldValue.serverTimestamp();
    tx.update(ref, {
      professionalUid, professionalName: ctx.professionalName, date: change.date, startMin, endMin: startMin + ctx.durationMin,
      startAt: Timestamp.fromMillis(start), endAt: Timestamp.fromMillis(svc.end), blockedUntil: Timestamp.fromMillis(block.end),
      isSqueeze: Boolean(change.squeeze),
      serviceIds: ctx.services.map((s) => s.id),
      services: ctx.services.map((s) => ({ id: s.id, name: s.name, durationMin: s.durationMin, priceCents: s.priceCents })),
      durationMin: ctx.durationMin, priceCents: ctx.priceCents,
      ...(change.notes !== undefined ? { notes: change.notes.slice(0, 500) } : {}),
      rescheduledFrom: { date: fresh.date, startMin: fresh.startMin, professionalUid: fresh.professionalUid },
      updatedAt: now, updatedBy: actor.uid,
    });
    tx.set(newLock, { updatedAt: now }, { merge: true });
    tx.set(oldLock, { updatedAt: now }, { merge: true });
    if (professionalUid !== fresh.professionalUid) {
      tx.update(db.doc(p.client(fresh.clientId)), { professionalUids: FieldValue.arrayUnion(professionalUid) });
    }
  });
}

/** Confirmar, concluir, marcar falta, cancelar (com motivo) ou desfazer falta. Cancelar preserva o registro. */
export async function setAppointmentStatus(db: Firestore, companyId: string, actor: Actor, id: string, to: AppointmentStatus, reason?: string) {
  const p = paths(companyId);
  const ref = db.doc(`${p.appointments}/${id}`);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const a = snap.data();
    if (!a) throw new BlyError('BLY_NOT_FOUND', 'Atendimento não encontrado.');
    if (!canManageAgendaOf(actor, a.professionalUid)) throw new BlyError('BLY_FORBIDDEN', 'Você não pode alterar esta agenda.');
    checkTransition(a.status, to);
    const lockRef = db.doc(p.lock(a.professionalUid, a.date));
    await tx.get(lockRef);
    const clientRef = db.doc(p.client(a.clientId));
    if (to === 'scheduled' && a.status === 'no_show') {
      // reativar ocupa a agenda de novo: precisa estar livre
      const tz = ((await tx.get(db.doc(p.company))).get('timezone') as string) || DEFAULT_TZ;
      const busy = await busyOfDay(tx, db, companyId, a.professionalUid, a.date, tz, id);
      const block = { start: (a.startAt as Timestamp).toMillis(), end: (a.blockedUntil as Timestamp).toMillis() };
      if (busy.some((b) => overlaps(block, b))) throw new BlyError('BLY_CONFLICT', 'O horário já foi ocupado por outro atendimento.');
    }
    const now = FieldValue.serverTimestamp();
    if (to === 'completed') {
      tx.update(clientRef, {
        visitsCount: FieldValue.increment(1), lastVisitAt: a.startAt, updatedAt: now, updatedBy: actor.uid,
        professionalUids: FieldValue.arrayUnion(a.professionalUid),
      });
    }
    tx.update(ref, {
      status: to,
      ...(to === 'cancelled' ? { cancelledAt: now, cancelledBy: actor.uid, cancelReason: (reason ?? '').trim().slice(0, 300) || null } : {}),
      ...(to === 'confirmed' ? { confirmedAt: now } : {}),
      ...(to === 'completed' ? { completedAt: now } : {}),
      updatedAt: now, updatedBy: actor.uid,
    });
    tx.set(lockRef, { updatedAt: now }, { merge: true });
  });
}

// ------------------------------------------------------------------ folgas, férias e bloqueios
export type TimeOffRequest = {
  professionalUid: string; kind: 'block' | 'day_off' | 'vacation';
  startDate: string; endDate?: string; startTime?: string; endTime?: string; reason?: string;
};

export function timeOffInterval(req: TimeOffRequest, tz: string): Interval & { dates: string[] } {
  if (!isDateStr(req.startDate)) throw new BlyError('BLY_INVALID', 'Data inicial inválida.');
  const endDate = req.kind === 'block' ? req.startDate : req.endDate || req.startDate;
  if (!isDateStr(endDate) || endDate < req.startDate) throw new BlyError('BLY_INVALID', 'Data final inválida.');
  let start: number;
  let end: number;
  if (req.kind === 'block') {
    const s = toMin(req.startTime ?? '');
    const e = toMin(req.endTime ?? '');
    if (s >= e) throw new BlyError('BLY_INVALID', 'O bloqueio precisa ter início antes do fim.');
    start = localToUtc(req.startDate, s, tz);
    end = localToUtc(req.startDate, e, tz);
  } else {
    start = localToUtc(req.startDate, 0, tz);
    end = localToUtc(addDays(endDate, 1), 0, tz);
  }
  const dates: string[] = [];
  for (let d = req.startDate; d <= endDate; d = addDays(d, 1)) dates.push(d);
  if (dates.length > 62) throw new BlyError('BLY_INVALID', 'O período máximo é de 62 dias. Divida em mais de um lançamento.');
  return { start, end, dates };
}

export async function createTimeOff(db: Firestore, companyId: string, actorUid: string, req: TimeOffRequest) {
  const p = paths(companyId);
  const tz = ((await db.doc(p.company).get()).get('timezone') as string) || DEFAULT_TZ;
  const iv = timeOffInterval(req, tz);
  const ref = db.collection(p.timeOff).doc();
  await db.runTransaction(async (tx) => {
    const locks = iv.dates.map((d) => db.doc(p.lock(req.professionalUid, d)));
    await Promise.all(locks.map((l) => tx.get(l)));
    const appts = await tx.get(db.collection(p.appointments).where('professionalUid', '==', req.professionalUid).where('date', 'in', iv.dates.slice(0, 30)));
    let clashes = appts.docs.filter((a) => (ACTIVE_STATUSES as readonly string[]).includes(a.get('status')) && overlaps(iv, { start: a.get('startAt').toMillis(), end: a.get('blockedUntil').toMillis() }));
    if (iv.dates.length > 30) {
      const more = await tx.get(db.collection(p.appointments).where('professionalUid', '==', req.professionalUid).where('date', 'in', iv.dates.slice(30)));
      clashes = clashes.concat(more.docs.filter((a) => (ACTIVE_STATUSES as readonly string[]).includes(a.get('status')) && overlaps(iv, { start: a.get('startAt').toMillis(), end: a.get('blockedUntil').toMillis() })));
    }
    if (clashes.length) {
      throw new BlyError('BLY_CONFLICT', `Existem ${clashes.length} atendimento(s) neste período. Reagende ou cancele antes de lançar o bloqueio.`);
    }
    const now = FieldValue.serverTimestamp();
    tx.create(ref, {
      professionalUid: req.professionalUid, kind: req.kind, startAt: Timestamp.fromMillis(iv.start), endAt: Timestamp.fromMillis(iv.end),
      startDate: req.startDate, endDate: iv.dates[iv.dates.length - 1], reason: (req.reason ?? '').slice(0, 200),
      createdAt: now, createdBy: actorUid, updatedAt: now, updatedBy: actorUid,
    });
    locks.forEach((l) => tx.set(l, { updatedAt: now }, { merge: true }));
  });
  return ref.id;
}

// ------------------------------------------------------------------ disponibilidade
export async function availability(db: Firestore, companyId: string, q: { professionalUid: string; serviceIds: string[]; date: string; excludeId?: string; notBefore?: number; stepMin?: number }) {
  const ctx = await loadContext(db, companyId, q.professionalUid, q.serviceIds);
  const work = workIntervals(q.date, ctx.company.businessHours ?? {}, ctx.pro.workingHours, ctx.tz);
  const busy = await db.runTransaction((tx) => busyOfDay(tx, db, companyId, q.professionalUid, q.date, ctx.tz, q.excludeId), { readOnly: true });
  const slots = freeSlots({ work, busy, durationMin: ctx.durationMin, blockMin: ctx.blockMin, stepMin: q.stepMin ?? 15, notBefore: q.notBefore ?? 0 });
  return { durationMin: ctx.durationMin, priceCents: ctx.priceCents, slots: slots.map((ms) => fmtMin(utcToLocal(ms, ctx.tz).minutes)), ctx };
}

export type { DocumentReference };
