/**
 * Cloud Functions da agenda (Fase 2): profissionais, horários, atendimentos,
 * bloqueios e agendamento online público.
 */
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { onDocumentWritten } from 'firebase-functions/v2/firestore';
import { BlyError, hasPerm, isValidEmail, onlyDigits } from './domain';
import {
  availability, canManageAgendaOf, canViewAgendaOf, createAppointments, createTimeOff, rescheduleAppointment,
  setAppointmentStatus, type Actor, type AppointmentStatus, type OnlineSettings,
} from './booking';
import { callable, data, db, loadMember, reqStr, requireUser } from './http';
import { DEFAULT_TZ, addDays, isDateStr, localToUtc, parseWeekHours, toMin, utcToLocal } from './time';

async function actorOf(companyId: string, uid: string): Promise<Actor> {
  const m = await loadMember(companyId, uid);
  if (!m || m.status !== 'active') throw new BlyError('BLY_FORBIDDEN', 'Você não tem acesso a esta empresa.');
  return { uid, role: m.role, perms: m.perms, status: m.status };
}
const need = (actor: Actor, key: string) => {
  if (!hasPerm(actor, key)) throw new BlyError('BLY_FORBIDDEN', 'Você não tem permissão para esta ação.');
};
const strArr = (v: unknown, max = 20) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, max) : []);

// ============================================================= CONFIGURAÇÕES DA AGENDA
/** Horário de funcionamento e regras do agendamento online da empresa. */
export const updateCompanySchedule = callable(async (req) => {
  const user = requireUser(req);
  const d = data(req);
  const companyId = reqStr(d, 'companyId');
  need(await actorOf(companyId, user.uid), 'settings.manage');
  const patch: Record<string, unknown> = { updatedAt: FieldValue.serverTimestamp(), updatedBy: user.uid };
  if (d.businessHours !== undefined) patch.businessHours = parseWeekHours(d.businessHours);
  if (d.onlineBooking !== undefined) {
    const o = (d.onlineBooking ?? {}) as Record<string, unknown>;
    const num = (v: unknown, min: number, max: number, def: number) => {
      const n = Number(v);
      return Number.isFinite(n) ? Math.min(Math.max(Math.round(n), min), max) : def;
    };
    patch.onlineBooking = {
      enabled: o.enabled === true,
      minAdvanceMin: num(o.minAdvanceMin, 0, 7 * 24 * 60, 120),
      maxDaysAhead: num(o.maxDaysAhead, 1, 180, 30),
      stepMin: [5, 10, 15, 20, 30, 60].includes(Number(o.stepMin)) ? Number(o.stepMin) : 15,
      cancellationNotice: typeof o.cancellationNotice === 'string' ? o.cancellationNotice.slice(0, 300) : '',
    } satisfies OnlineSettings & { cancellationNotice: string };
  }
  await db.doc(`companies/${companyId}`).update(patch);
  return { ok: true };
});

/** Configurações do profissional na agenda (horários, especialidades, cor, agendamento online). */
export const saveProfessional = callable(async (req) => {
  const user = requireUser(req);
  const d = data(req);
  const companyId = reqStr(d, 'companyId');
  const uid = reqStr(d, 'uid');
  need(await actorOf(companyId, user.uid), 'team.manage');
  const member = await loadMember(companyId, uid);
  if (!member) throw new BlyError('BLY_NOT_FOUND', 'Pessoa não encontrada.');
  const color = typeof d.color === 'string' && /^#[0-9A-Fa-f]{6}$/.test(d.color) ? d.color : '#D00072';
  await db.doc(`companies/${companyId}/professionals/${uid}`).set({
    uid,
    displayName: member.displayName,
    workingHours: parseWeekHours(d.workingHours),
    specialties: strArr(d.specialties, 10),
    color,
    bio: typeof d.bio === 'string' ? d.bio.slice(0, 300) : '',
    acceptsOnline: d.acceptsOnline !== false,
    active: d.active !== false,
    updatedAt: FieldValue.serverTimestamp(),
    updatedBy: user.uid,
  }, { merge: true });
  return { ok: true };
});

// ============================================================= ATENDIMENTOS
export const getAvailability = callable(async (req) => {
  const user = requireUser(req);
  const d = data(req);
  const companyId = reqStr(d, 'companyId');
  const professionalUid = reqStr(d, 'professionalUid');
  const actor = await actorOf(companyId, user.uid);
  if (!canViewAgendaOf(actor, professionalUid) && !canManageAgendaOf(actor, professionalUid)) throw new BlyError('BLY_FORBIDDEN', 'Você não pode ver esta agenda.');
  const date = reqStr(d, 'date');
  if (!isDateStr(date)) throw new BlyError('BLY_INVALID', 'Data inválida.');
  const r = await availability(db, companyId, {
    professionalUid, serviceIds: strArr(d.serviceIds, 6), date,
    excludeId: typeof d.excludeId === 'string' ? d.excludeId : undefined, stepMin: Number(d.stepMin) || 15,
  });
  return { slots: r.slots, durationMin: r.durationMin, priceCents: r.priceCents };
});

export const createAppointment = callable(async (req) => {
  const user = requireUser(req);
  const d = data(req);
  const companyId = reqStr(d, 'companyId');
  const professionalUid = reqStr(d, 'professionalUid');
  const actor = await actorOf(companyId, user.uid);
  if (!canManageAgendaOf(actor, professionalUid)) throw new BlyError('BLY_FORBIDDEN', 'Você não pode marcar nesta agenda.');
  const rec = d.recurrence as { freq?: string; count?: number } | null | undefined;
  const ids = await createAppointments(db, companyId, user.uid, {
    professionalUid, serviceIds: strArr(d.serviceIds, 6), clientId: reqStr(d, 'clientId'), date: reqStr(d, 'date'), time: reqStr(d, 'time'),
    notes: typeof d.notes === 'string' ? d.notes : '', unitId: typeof d.unitId === 'string' ? d.unitId : null, squeeze: d.squeeze === true,
    recurrence: rec && ['weekly', 'biweekly', 'monthly'].includes(String(rec.freq)) ? { freq: rec.freq as 'weekly', count: Number(rec.count) || 1 } : null,
    source: 'staff',
  });
  return { ids };
});

export const updateAppointment = callable(async (req) => {
  const user = requireUser(req);
  const d = data(req);
  const companyId = reqStr(d, 'companyId');
  const actor = await actorOf(companyId, user.uid);
  await rescheduleAppointment(db, companyId, actor, reqStr(d, 'id'), {
    date: reqStr(d, 'date'), time: reqStr(d, 'time'),
    professionalUid: typeof d.professionalUid === 'string' ? d.professionalUid : undefined,
    serviceIds: d.serviceIds !== undefined ? strArr(d.serviceIds, 6) : undefined,
    notes: typeof d.notes === 'string' ? d.notes : undefined,
    squeeze: d.squeeze === true,
  });
  return { ok: true };
});

export const changeAppointmentStatus = callable(async (req) => {
  const user = requireUser(req);
  const d = data(req);
  const companyId = reqStr(d, 'companyId');
  const to = reqStr(d, 'status') as AppointmentStatus;
  if (!['scheduled', 'confirmed', 'completed', 'cancelled', 'no_show'].includes(to)) throw new BlyError('BLY_INVALID', 'Situação inválida.');
  await setAppointmentStatus(db, companyId, await actorOf(companyId, user.uid), reqStr(d, 'id'), to, typeof d.reason === 'string' ? d.reason : undefined);
  return { ok: true };
});

// ============================================================= FOLGAS, FÉRIAS E BLOQUEIOS
export const addTimeOff = callable(async (req) => {
  const user = requireUser(req);
  const d = data(req);
  const companyId = reqStr(d, 'companyId');
  const professionalUid = reqStr(d, 'professionalUid');
  const kind = reqStr(d, 'kind');
  if (!['block', 'day_off', 'vacation'].includes(kind)) throw new BlyError('BLY_INVALID', 'Tipo inválido.');
  const actor = await actorOf(companyId, user.uid);
  // folgas e férias: gestão da equipe; bloqueio de horário: também o próprio profissional
  const allowed = hasPerm(actor, 'team.manage') || (kind === 'block' && canManageAgendaOf(actor, professionalUid));
  if (!allowed) throw new BlyError('BLY_FORBIDDEN', 'Você não pode lançar este bloqueio.');
  const id = await createTimeOff(db, companyId, user.uid, {
    professionalUid, kind: kind as 'block', startDate: reqStr(d, 'startDate'),
    endDate: typeof d.endDate === 'string' ? d.endDate : undefined,
    startTime: typeof d.startTime === 'string' ? d.startTime : undefined,
    endTime: typeof d.endTime === 'string' ? d.endTime : undefined,
    reason: typeof d.reason === 'string' ? d.reason : '',
  });
  return { id };
});

export const removeTimeOff = callable(async (req) => {
  const user = requireUser(req);
  const d = data(req);
  const companyId = reqStr(d, 'companyId');
  const ref = db.doc(`companies/${companyId}/timeOff/${reqStr(d, 'id')}`);
  const snap = await ref.get();
  if (!snap.exists) throw new BlyError('BLY_NOT_FOUND', 'Bloqueio não encontrado.');
  const actor = await actorOf(companyId, user.uid);
  const t = snap.data()!;
  const allowed = hasPerm(actor, 'team.manage') || (t.kind === 'block' && canManageAgendaOf(actor, t.professionalUid));
  if (!allowed) throw new BlyError('BLY_FORBIDDEN', 'Você não pode remover este bloqueio.');
  await ref.delete(); // a auditoria guarda o registro removido
  return { ok: true };
});

// ============================================================= AGENDAMENTO ONLINE (público)
async function publicCompanyBySlug(slug: unknown) {
  if (typeof slug !== 'string' || !/^[a-z0-9-]{3,48}$/.test(slug)) throw new BlyError('BLY_NOT_FOUND', 'Página de agendamento não encontrada.');
  const s = await db.doc(`slugs/${slug}`).get();
  const companyId = s.get('companyId') as string | undefined;
  if (!companyId) throw new BlyError('BLY_NOT_FOUND', 'Página de agendamento não encontrada.');
  const company = (await db.doc(`companies/${companyId}`).get()).data();
  if (!company || company.status !== 'active' || !company.onlineBooking?.enabled) {
    throw new BlyError('BLY_UNAVAILABLE', 'Este estabelecimento não está recebendo agendamentos online no momento.');
  }
  const settings: Required<OnlineSettings> = { enabled: true, minAdvanceMin: 120, maxDaysAhead: 30, stepMin: 15, ...company.onlineBooking };
  return { companyId, company, settings, tz: (company.timezone as string) || DEFAULT_TZ };
}

async function onlineProfessionals(companyId: string) {
  const [members, pros] = await Promise.all([
    db.collection(`companies/${companyId}/members`).where('status', '==', 'active').where('isProfessional', '==', true).get(),
    db.collection(`companies/${companyId}/professionals`).get(),
  ]);
  const settings = new Map(pros.docs.map((p) => [p.id, p.data()]));
  return members.docs
    .filter((m) => settings.get(m.id)?.active !== false && settings.get(m.id)?.acceptsOnline !== false)
    .map((m) => ({ uid: m.id, name: String(m.get('displayName') ?? '').split(' ')[0] || 'Profissional' }));
}

/** Dados públicos mínimos da página de agendamento (nunca expõe clientes ou equipe completa). */
export const publicCompany = callable(async (req) => {
  const { companyId, company, settings } = await publicCompanyBySlug(data(req).slug);
  const [services, units, pros] = await Promise.all([
    db.collection(`companies/${companyId}/services`).where('active', '==', true).where('onlineBooking', '==', true).get(),
    db.collection(`companies/${companyId}/units`).where('active', '==', true).get(),
    onlineProfessionals(companyId),
  ]);
  const proIds = new Set(pros.map((p) => p.uid));
  return {
    tradeName: company.tradeName as string,
    phone: (company.phone as string | null) ?? null,
    maxDaysAhead: settings.maxDaysAhead,
    cancellationNotice: (company.onlineBooking?.cancellationNotice as string) ?? '',
    units: units.docs.map((u) => ({ name: u.get('name'), city: u.get('city') ?? null, street: u.get('street') ?? null, number: u.get('number') ?? null })),
    services: services.docs
      .map((s) => {
        const enabled = (s.get('professionalUids') as string[] | undefined) ?? [];
        // lista vazia = todos os profissionais realizam o serviço
        const uids = enabled.length ? enabled.filter((u) => proIds.has(u)) : [...proIds];
        return { id: s.id, name: s.get('name') as string, durationMin: s.get('durationMin') as number, priceCents: s.get('priceCents') as number, description: (s.get('description') as string) ?? '', professionalUids: uids };
      })
      .filter((s) => s.professionalUids.length > 0)
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')),
    professionals: pros,
  };
});

function checkOnlineDate(date: string, settings: Required<OnlineSettings>, tz: string, now = Date.now()) {
  if (!isDateStr(date)) throw new BlyError('BLY_INVALID', 'Data inválida.');
  const today = utcToLocal(now, tz).date;
  if (date < today || date > addDays(today, settings.maxDaysAhead)) throw new BlyError('BLY_INVALID', 'Escolha uma data dentro do período de agendamento.');
}

export const publicAvailability = callable(async (req) => {
  const d = data(req);
  const { companyId, settings, tz } = await publicCompanyBySlug(d.slug);
  const date = reqStr(d, 'date');
  checkOnlineDate(date, settings, tz);
  const serviceId = reqStr(d, 'serviceId');
  const pros = await onlineProfessionals(companyId);
  const wanted = typeof d.professionalUid === 'string' && d.professionalUid ? pros.filter((p) => p.uid === d.professionalUid) : pros;
  const notBefore = Date.now() + settings.minAdvanceMin * 60_000;
  const byTime = new Map<string, string>(); // horário → primeiro profissional livre
  for (const p of wanted) {
    try {
      const r = await availability(db, companyId, { professionalUid: p.uid, serviceIds: [serviceId], date, notBefore, stepMin: settings.stepMin });
      for (const t of r.slots) if (!byTime.has(t)) byTime.set(t, p.uid);
    } catch (e) {
      if (!(e instanceof BlyError) || e.code !== 'BLY_UNAVAILABLE') throw e; // profissional não faz o serviço: ignora
    }
  }
  return { slots: [...byTime.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([time, professionalUid]) => ({ time, professionalUid })) };
});

export const publicBook = callable(async (req) => {
  const d = data(req);
  const { companyId, settings, tz } = await publicCompanyBySlug(d.slug);
  const date = reqStr(d, 'date');
  checkOnlineDate(date, settings, tz);
  const name = reqStr(d, 'name').slice(0, 120);
  const phone = onlyDigits(reqStr(d, 'phone'));
  const email = typeof d.email === 'string' ? d.email.trim().toLowerCase() : '';
  if (name.length < 3) throw new BlyError('BLY_INVALID', 'Informe seu nome completo.');
  if (!/^[0-9]{10,13}$/.test(phone)) throw new BlyError('BLY_INVALID', 'Informe um celular válido com DDD.');
  if (email && !isValidEmail(email)) throw new BlyError('BLY_INVALID', 'E-mail inválido.');
  if (d.consent !== true) throw new BlyError('BLY_INVALID', 'É preciso concordar com o uso dos dados para o agendamento.');

  // cliente identificado pelo celular dentro desta empresa
  const clients = db.collection(`companies/${companyId}/clients`);
  const found = await clients.where('phone', '==', phone).limit(1).get();
  let clientId: string;
  if (found.empty) {
    const ref = clients.doc();
    await ref.create({
      name, phone, email: email || null, birthDate: null, birthMMDD: null, notes: '', preferences: '', tags: [], source: 'online',
      consentAt: FieldValue.serverTimestamp(), active: true, professionalUids: [], visitsCount: 0, lastVisitAt: null,
      nameLower: name.toLowerCase(), createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(), updatedBy: null,
    });
    clientId = ref.id;
  } else {
    clientId = found.docs[0]!.id;
    // limite contra abuso: no máximo 3 agendamentos online futuros por celular
    const future = await db.collection(`companies/${companyId}/appointments`)
      .where('clientId', '==', clientId).where('startAt', '>', Timestamp.now()).get();
    if (future.docs.filter((a) => a.get('source') === 'online' && ['scheduled', 'confirmed'].includes(a.get('status'))).length >= 3) {
      throw new BlyError('BLY_LIMIT', 'Você já tem agendamentos em aberto. Para marcar mais, fale com o estabelecimento.');
    }
  }

  const time = reqStr(d, 'time');
  const professionalUid = reqStr(d, 'professionalUid');
  const pros = await onlineProfessionals(companyId);
  if (!pros.some((p) => p.uid === professionalUid)) throw new BlyError('BLY_UNAVAILABLE', 'Profissional indisponível para agendamento online.');
  const start = Date.now() + settings.minAdvanceMin * 60_000;
  if (localToUtc(date, toMin(time), tz) < start) throw new BlyError('BLY_INVALID', 'Este horário não está mais disponível. Escolha outro.');
  const ids = await createAppointments(db, companyId, 'online', {
    professionalUid, serviceIds: [reqStr(d, 'serviceId')], clientId, date, time,
    notes: typeof d.notes === 'string' ? d.notes : '', source: 'online',
  });
  return { appointmentId: ids[0], date, time };
});

// ============================================================= SINCRONIZAÇÃO

/**
 * Mantém companies/{id}/professionals/{uid} em dia com o vínculo: quem atende
 * aparece na agenda (com nome legível por toda a equipe); quem deixa de atender sai.
 */
export const syncProfessionalProfile = onDocumentWritten('companies/{companyId}/members/{uid}', async (e) => {
  const after = e.data?.after.data();
  const ref = db.doc(`companies/${e.params.companyId}/professionals/${e.params.uid}`);
  const snap = await ref.get();
  const inAgenda = Boolean(after && after.status === 'active' && after.isProfessional);
  if (inAgenda) {
    await ref.set({
      uid: e.params.uid, displayName: after!.displayName ?? '', inAgenda: true,
      ...(snap.exists ? {} : { workingHours: {}, specialties: [], color: '#D00072', bio: '', acceptsOnline: true, active: true }),
    }, { merge: true });
  } else if (snap.exists && snap.get('inAgenda') !== false) {
    await ref.set({ inAgenda: false }, { merge: true });
  }
});
