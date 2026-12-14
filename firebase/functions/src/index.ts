/**
 * BLYSE — Cloud Functions (região São Paulo).
 * Toda escrita sensível passa por aqui: criação de empresa, convites, vínculos,
 * permissões e auditoria. As Security Rules bloqueiam essas escritas no cliente.
 */
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, Timestamp, type DocumentData } from 'firebase-admin/firestore';
import { onDocumentUpdated, onDocumentWritten } from 'firebase-functions/v2/firestore';
import * as functionsV1 from 'firebase-functions/v1';
import type { Role } from './catalog.generated';
import {
  BlyError, INVITE_TTL_MS, changedKeys, checkInvite, checkSetPermission, checkUpdateMember, effectivePerms,
  hashToken, invitationState, isRole, isTokenShape, isValidEmail, newInviteToken, parseCompanyInput, redactForAudit,
  type MemberStatus,
} from './domain';
import { REGION, callable, companyRef, data, db, loadMember, memberRef, profileOf, reqStr, requirePerm, requireUser, type Member } from './http';

export * from './agenda';

// ============================================================= EMPRESA
/** Cria empresa + unidade principal + vínculo de proprietário numa transação. */
export const createCompany = callable(async (req) => {
  const user = requireUser(req, true);
  const input = parseCompanyInput(data(req));
  const owned = await db.collectionGroup('members').where('uid', '==', user.uid).where('role', '==', 'owner').where('status', '==', 'active').count().get();
  if (owned.data().count >= 10) throw new BlyError('BLY_LIMIT', 'Limite de empresas por conta atingido.');
  const profile = await profileOf(user.uid);

  const ref = db.collection('companies').doc();
  await db.runTransaction(async (tx) => {
    const slugRef = db.doc(`slugs/${input.slug}`);
    if ((await tx.get(slugRef)).exists) throw new BlyError('BLY_SLUG_TAKEN', 'Este endereço de agendamento já está em uso.');
    const now = FieldValue.serverTimestamp();
    tx.create(slugRef, { companyId: ref.id, createdAt: now });
    tx.create(ref, {
      ...input, legalName: null, email: null, timezone: 'America/Sao_Paulo', currency: 'BRL', logoPath: null,
      status: 'active', planCode: 'trial', trialEndsAt: Timestamp.fromMillis(Date.now() + 14 * 86400000),
      createdBy: user.uid, createdAt: now, updatedAt: now, updatedBy: user.uid,
    });
    tx.create(ref.collection('units').doc(), {
      name: input.tradeName, isMain: true, active: true, createdAt: now, updatedAt: now, updatedBy: user.uid,
    });
    tx.create(memberRef(ref.id, user.uid), {
      uid: user.uid, role: 'owner', status: 'active', isProfessional: input.kind === 'autonomous',
      perms: effectivePerms('owner'), overrides: {}, unitIds: [],
      displayName: profile.fullName || user.name, email: user.email,
      companyName: input.tradeName, companySlug: input.slug, companyKind: input.kind,
      createdAt: now, updatedAt: now, updatedBy: user.uid,
    } satisfies Partial<Member> & DocumentData);
  });
  return { companyId: ref.id };
});

/** Atualiza dados da empresa (slug com unicidade garantida). */
export const updateCompany = callable(async (req) => {
  const user = requireUser(req);
  const d = data(req);
  const companyId = reqStr(d, 'companyId');
  const input = parseCompanyInput(d, true);
  await db.runTransaction(async (tx) => {
    await requirePerm(companyId, user.uid, 'settings.manage', tx);
    const snap = await tx.get(companyRef(companyId));
    if (!snap.exists) throw new BlyError('BLY_NOT_FOUND', 'Empresa não encontrada.');
    const current = snap.data()!;
    if (input.slug && input.slug !== current.slug) {
      const newSlug = db.doc(`slugs/${input.slug}`);
      if ((await tx.get(newSlug)).exists) throw new BlyError('BLY_SLUG_TAKEN', 'Este endereço de agendamento já está em uso.');
      tx.create(newSlug, { companyId, createdAt: FieldValue.serverTimestamp() });
      tx.delete(db.doc(`slugs/${current.slug}`));
    }
    tx.update(companyRef(companyId), { ...input, updatedAt: FieldValue.serverTimestamp(), updatedBy: user.uid });
  });
  return { ok: true };
});

// ============================================================= CONVITES
export const createInvitation = callable(async (req) => {
  const user = requireUser(req);
  const d = data(req);
  const companyId = reqStr(d, 'companyId');
  const email = reqStr(d, 'email').toLowerCase();
  if (!isValidEmail(email)) throw new BlyError('BLY_INVALID', 'Informe um e-mail válido.');
  const caller = await requirePerm(companyId, user.uid, 'users.manage');
  checkInvite(caller.role, d.role);
  const role = d.role as Role;

  const existing = await db.collection(`companies/${companyId}/members`).where('email', '==', email).where('status', '==', 'active').limit(1).get();
  if (!existing.empty) throw new BlyError('BLY_ALREADY_MEMBER', 'Esta pessoa já faz parte da equipe.');

  const token = newInviteToken();
  const invites = db.collection(`companies/${companyId}/invitations`);
  const open = await invites.where('email', '==', email).where('status', '==', 'open').get();
  const batch = db.batch();
  open.docs.forEach((doc) => batch.update(doc.ref, { status: 'revoked', revokedAt: FieldValue.serverTimestamp(), updatedBy: user.uid }));
  batch.create(invites.doc(), {
    email, role, isProfessional: role === 'professional' || d.isProfessional === true,
    tokenHash: hashToken(token), status: 'open', invitedBy: user.uid,
    expiresAt: Timestamp.fromMillis(Date.now() + INVITE_TTL_MS), createdAt: FieldValue.serverTimestamp(), updatedBy: user.uid,
  });
  await batch.commit();
  return { token }; // exibido uma única vez para compartilhar o link
});

export const revokeInvitation = callable(async (req) => {
  const user = requireUser(req);
  const d = data(req);
  const companyId = reqStr(d, 'companyId');
  await requirePerm(companyId, user.uid, 'users.manage');
  const ref = db.doc(`companies/${companyId}/invitations/${reqStr(d, 'invitationId')}`);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new BlyError('BLY_NOT_FOUND', 'Convite não encontrado.');
    if (snap.data()!.status === 'open') tx.update(ref, { status: 'revoked', revokedAt: FieldValue.serverTimestamp(), updatedBy: user.uid });
  });
  return { ok: true };
});

async function findInvitation(token: unknown) {
  if (!isTokenShape(token)) return null;
  const q = await db.collectionGroup('invitations').where('tokenHash', '==', hashToken(token)).limit(1).get();
  return q.docs[0] ?? null;
}

/** Prévia do convite para a tela de aceite (só quem tem o token). */
export const invitationPreview = callable(async (req) => {
  requireUser(req);
  const doc = await findInvitation(data(req).token);
  if (!doc) return null;
  const inv = doc.data();
  const company = await doc.ref.parent.parent!.get();
  return {
    companyName: company.get('tradeName') as string,
    role: inv.role as Role,
    email: inv.email as string,
    status: invitationState({ ...inv, expiresAtMs: (inv.expiresAt as Timestamp).toMillis() }, Date.now()),
  };
});

export const acceptInvitation = callable(async (req) => {
  const user = requireUser(req, true); // e-mail confirmado: evita aceitar convite com e-mail alheio
  const found = await findInvitation(data(req).token);
  if (!found) throw new BlyError('BLY_INVITE_INVALID', 'Convite inválido ou cancelado.');
  const companyId = found.ref.parent.parent!.id;
  const profile = await profileOf(user.uid);

  await db.runTransaction(async (tx) => {
    const inv = (await tx.get(found.ref)).data()!;
    const state = invitationState({ ...inv, expiresAtMs: (inv.expiresAt as Timestamp).toMillis() }, Date.now());
    if (state === 'revoked') throw new BlyError('BLY_INVITE_INVALID', 'Convite inválido ou cancelado.');
    if (state === 'used') throw new BlyError('BLY_INVITE_USED', 'Este convite já foi utilizado.');
    if (state === 'expired') throw new BlyError('BLY_INVITE_EXPIRED', 'Este convite expirou. Peça um novo.');
    if (String(inv.email).toLowerCase() !== user.email) throw new BlyError('BLY_INVITE_EMAIL', 'Este convite foi enviado para outro e-mail.');

    const company = (await tx.get(companyRef(companyId))).data()!;
    const existing = await loadMember(companyId, user.uid, tx);
    const now = FieldValue.serverTimestamp();
    if (existing?.role !== 'owner') {
      tx.set(memberRef(companyId, user.uid), {
        uid: user.uid, role: inv.role, status: 'active', isProfessional: inv.isProfessional === true,
        perms: effectivePerms(inv.role as Role), overrides: {}, unitIds: [],
        displayName: profile.fullName || user.name, email: user.email,
        companyName: company.tradeName, companySlug: company.slug, companyKind: company.kind,
        ...(existing ? {} : { createdAt: now }), updatedAt: now, updatedBy: user.uid,
      }, { merge: true });
    }
    tx.update(found.ref, { status: 'used', acceptedAt: now, acceptedBy: user.uid, updatedBy: user.uid });
  });
  return { companyId };
});

// ============================================================= VÍNCULOS E PERMISSÕES
export const updateMember = callable(async (req) => {
  const user = requireUser(req);
  const d = data(req);
  const companyId = reqStr(d, 'companyId');
  const targetUid = reqStr(d, 'uid');
  if (d.role !== undefined && d.role !== null && !isRole(d.role)) throw new BlyError('BLY_INVALID', 'Perfil inválido.');
  if (d.status !== undefined && d.status !== null && !['active', 'suspended', 'removed'].includes(String(d.status))) {
    throw new BlyError('BLY_INVALID', 'Status inválido.');
  }

  // consulta fora da transação: proprietários ativos além do alvo
  const owners = await db.collection(`companies/${companyId}/members`).where('role', '==', 'owner').where('status', '==', 'active').get();

  await db.runTransaction(async (tx) => {
    const caller = await requirePerm(companyId, user.uid, 'users.manage', tx);
    const target = await loadMember(companyId, targetUid, tx);
    if (!target) throw new BlyError('BLY_NOT_FOUND', 'Pessoa não encontrada.');
    const newRole = (d.role as Role | undefined) ?? target.role;
    const newStatus = (d.status as MemberStatus | undefined) ?? target.status;
    checkUpdateMember({
      callerRole: caller.role, targetRole: target.role, targetStatus: target.status, newRole, newStatus,
      isSelf: targetUid === user.uid, otherActiveOwners: owners.docs.filter((o) => o.id !== targetUid).length,
    });
    const displayName = typeof d.displayName === 'string' ? d.displayName.trim().slice(0, 80) : undefined;
    tx.update(memberRef(companyId, targetUid), {
      role: newRole,
      status: newStatus,
      perms: effectivePerms(newRole, newRole === 'owner' ? {} : target.overrides),
      ...(newRole === 'owner' ? { overrides: {} } : {}),
      ...(typeof d.isProfessional === 'boolean' ? { isProfessional: d.isProfessional } : {}),
      ...(displayName !== undefined ? { displayName: displayName || target.displayName } : {}),
      updatedAt: FieldValue.serverTimestamp(), updatedBy: user.uid,
    });
  });
  return { ok: true };
});

export const setMemberPermission = callable(async (req) => {
  const user = requireUser(req);
  const d = data(req);
  const companyId = reqStr(d, 'companyId');
  const targetUid = reqStr(d, 'uid');
  const key = reqStr(d, 'permission');
  const granted = d.granted === true ? true : d.granted === false ? false : null;

  await db.runTransaction(async (tx) => {
    const caller = await requirePerm(companyId, user.uid, 'users.manage', tx);
    const target = await loadMember(companyId, targetUid, tx);
    if (!target) throw new BlyError('BLY_NOT_FOUND', 'Pessoa não encontrada.');
    checkSetPermission({ callerRole: caller.role, callerPerms: caller.perms, targetRole: target.role, isSelf: targetUid === user.uid, key, granted });
    const overrides = { ...(target.overrides ?? {}) };
    if (granted === null) delete overrides[key];
    else overrides[key] = granted;
    tx.update(memberRef(companyId, targetUid), {
      overrides, perms: effectivePerms(target.role, overrides), updatedAt: FieldValue.serverTimestamp(), updatedBy: user.uid,
    });
  });
  return { ok: true };
});

// ============================================================= PERFIL E LGPD
/** Conclui o cadastro: nome no perfil e aceite dos Termos/Política (LGPD). */
export const completeSignup = callable(async (req) => {
  const user = requireUser(req);
  const d = data(req);
  const version = reqStr(d, 'termsVersion').slice(0, 40);
  const fullName = typeof d.fullName === 'string' ? d.fullName.trim().slice(0, 120) : '';
  await db.doc(`users/${user.uid}`).set({
    ...(fullName ? { fullName } : {}),
    email: user.email,
    acceptedTermsVersion: version,
    acceptedTermsAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  }, { merge: true });
  if (fullName) await getAuth().updateUser(user.uid, { displayName: fullName });
  return { ok: true };
});

/** Cria o perfil pessoal quando a conta é criada no Firebase Auth. */
export const onUserCreated = functionsV1.region(REGION).auth.user().onCreate(async (u) => {
  // create-if-absent: completeSignup pode ter rodado antes deste gatilho
  await db.runTransaction(async (tx) => {
    const ref = db.doc(`users/${u.uid}`);
    const snap = await tx.get(ref);
    const base = { email: (u.email ?? '').toLowerCase(), createdAt: FieldValue.serverTimestamp() };
    if (snap.exists) tx.update(ref, base);
    else tx.create(ref, { ...base, fullName: (u.displayName ?? '').slice(0, 120), phone: null, avatarPath: null, acceptedTermsVersion: null, acceptedTermsAt: null, updatedAt: FieldValue.serverTimestamp() });
  });
});

/** Mantém o nome exibido na equipe igual ao perfil da pessoa. */
export const onUserProfileUpdated = onDocumentUpdated('users/{uid}', async (event) => {
  const before = event.data?.before.data();
  const after = event.data?.after.data();
  if (!after || before?.fullName === after.fullName) return;
  const memberships = await db.collectionGroup('members').where('uid', '==', event.params.uid).get();
  const batch = db.batch();
  memberships.docs.forEach((m) => batch.update(m.ref, { displayName: after.fullName }));
  await batch.commit();
});

/** Mantém nome/slug/tipo da empresa copiados nos vínculos (tela "minhas empresas"). */
export const onCompanyUpdated = onDocumentUpdated('companies/{companyId}', async (event) => {
  const b = event.data?.before.data();
  const a = event.data?.after.data();
  if (!a || !b || (a.tradeName === b.tradeName && a.slug === b.slug && a.kind === b.kind)) return;
  const members = await db.collection(`companies/${event.params.companyId}/members`).get();
  const batch = db.batch();
  members.docs.forEach((m) => batch.update(m.ref, { companyName: a.tradeName, companySlug: a.slug, companyKind: a.kind }));
  await batch.commit();
});

// ============================================================= AUDITORIA
async function writeAudit(companyId: string, entity: string, entityId: string, before: DocumentData | undefined, after: DocumentData | undefined, personal = false) {
  const action = !before ? 'create' : !after ? 'delete' : 'update';
  const b0 = redactForAudit(before);
  const a0 = redactForAudit(after);
  const fields = changedKeys(b0, a0);
  // dados pessoais de clientes (LGPD): o registro guarda só QUAIS campos mudaram, não os valores
  const b = personal ? null : b0;
  const a = personal ? null : a0;
  if (action === 'update' && fields.length === 0) return; // só carimbos de data mudaram
  await db.collection(`companies/${companyId}/audit`).add({
    action, entity, entityId,
    // Quem age sempre grava updatedAt+updatedBy; sincronizações internas não mudam updatedAt.
    actorId: after && (!before || JSON.stringify(before.updatedAt) !== JSON.stringify(after.updatedAt))
      ? ((after.updatedBy as string | undefined) ?? null)
      : null,
    fields, before: b, after: a, createdAt: FieldValue.serverTimestamp(),
  });
}

export const auditCompany = onDocumentWritten('companies/{companyId}', (e) =>
  writeAudit(e.params.companyId, 'company', e.params.companyId, e.data?.before.data(), e.data?.after.data()));
export const auditUnits = onDocumentWritten('companies/{companyId}/units/{id}', (e) =>
  writeAudit(e.params.companyId, 'unit', e.params.id, e.data?.before.data(), e.data?.after.data()));
export const auditMembers = onDocumentWritten('companies/{companyId}/members/{id}', (e) =>
  writeAudit(e.params.companyId, 'member', e.params.id, e.data?.before.data(), e.data?.after.data()));
export const auditInvitations = onDocumentWritten('companies/{companyId}/invitations/{id}', (e) =>
  writeAudit(e.params.companyId, 'invitation', e.params.id, e.data?.before.data(), e.data?.after.data()));

// Fase 2 — agenda, serviços e clientes
const auditOf = (collection: string, entity: string, personal = false) =>
  onDocumentWritten(`companies/{companyId}/${collection}/{id}`, (e) =>
    writeAudit(e.params.companyId, entity, e.params.id, e.data?.before.data(), e.data?.after.data(), personal));
export const auditServices = auditOf('services', 'service');
export const auditServiceCategories = auditOf('serviceCategories', 'serviceCategory');
export const auditProfessionals = auditOf('professionals', 'professional');
export const auditAppointments = auditOf('appointments', 'appointment');
export const auditTimeOff = auditOf('timeOff', 'timeOff');
export const auditClients = auditOf('clients', 'client', true);
export const auditWaitlist = auditOf('waitlist', 'waitlist', true);
