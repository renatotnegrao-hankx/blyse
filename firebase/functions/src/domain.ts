/**
 * Regras de negócio puras (sem Firebase) — testadas em domain.test.ts.
 * As Cloud Functions chamam estas funções antes de gravar qualquer coisa.
 */
import { createHash, randomBytes } from 'node:crypto';
import { PERMISSION_KEYS, ROLE_DEFAULTS, ROLES, type Role } from './catalog.generated';

export type MemberStatus = 'active' | 'suspended' | 'removed';
export type Overrides = Record<string, boolean>;

/** Códigos de erro de negócio (o app traduz/mostra a mensagem que acompanha). */
export type BlyCode =
  | 'BLY_UNAUTHENTICATED' | 'BLY_EMAIL_NOT_VERIFIED' | 'BLY_FORBIDDEN' | 'BLY_INVALID' | 'BLY_NOT_FOUND'
  | 'BLY_LIMIT' | 'BLY_SLUG_TAKEN' | 'BLY_INVALID_ROLE' | 'BLY_ALREADY_MEMBER' | 'BLY_INVITE_INVALID'
  | 'BLY_INVITE_USED' | 'BLY_INVITE_EXPIRED' | 'BLY_INVITE_EMAIL' | 'BLY_SELF_CHANGE' | 'BLY_LAST_OWNER'
  | 'BLY_CONFLICT' | 'BLY_OUTSIDE_HOURS' | 'BLY_UNAVAILABLE' | 'BLY_INVALID_STATUS'
  | 'BLY_CASH_OPEN' | 'BLY_CASH_CLOSED' | 'BLY_ALREADY_PAID' | 'BLY_PAYMENT_MISMATCH' | 'BLY_NOTHING';

export class BlyError extends Error {
  constructor(public readonly code: BlyCode, message: string) {
    super(message);
  }
}

export const isRole = (v: unknown): v is Role => typeof v === 'string' && (ROLES as readonly string[]).includes(v);
export const isPermission = (v: unknown): v is string => typeof v === 'string' && PERMISSION_KEYS.includes(v);

/** Permissões efetivas = padrão do perfil ajustado pelos overrides. Proprietário: todas. */
export function effectivePerms(role: Role, overrides: Overrides = {}): string[] {
  if (role === 'owner') return [...PERMISSION_KEYS].sort();
  const set = new Set(ROLE_DEFAULTS[role]);
  for (const [key, granted] of Object.entries(overrides)) {
    if (!PERMISSION_KEYS.includes(key)) continue;
    if (granted) set.add(key);
    else set.delete(key);
  }
  return [...set].sort();
}

export function hasPerm(member: { role: Role; perms?: string[]; status: string } | null | undefined, key: string): boolean {
  if (!member || member.status !== 'active') return false;
  return member.role === 'owner' || (member.perms ?? []).includes(key);
}

// ----------------------------------------------------------------- validação
export const onlyDigits = (v: string) => v.replace(/\D/g, '');

export function slugify(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
    .replace(/-+$/g, '');
}
export const isValidSlug = (s: string) => /^[a-z0-9](?:[a-z0-9-]{1,46}[a-z0-9])$/.test(s);
export const isValidEmail = (e: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e.trim());
export const isValidPhoneDigits = (d: string) => d === '' || /^[0-9]{10,13}$/.test(d);

export function isValidDocument(raw: string): boolean {
  const d = onlyDigits(raw);
  if (d.length === 0) return true;
  if (/^(\d)\1+$/.test(d)) return false;
  const n = [...d].map(Number);
  if (d.length === 11) {
    const calc = (len: number) => {
      let sum = 0;
      for (let i = 0; i < len; i++) sum += n[i]! * (len + 1 - i);
      const r = (sum * 10) % 11;
      return r === 10 ? 0 : r;
    };
    return calc(9) === n[9] && calc(10) === n[10];
  }
  if (d.length === 14) {
    const calc = (len: number) => {
      const w = len === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
      const sum = w.reduce((acc, wi, i) => acc + wi * n[i]!, 0);
      const r = sum % 11;
      return r < 2 ? 0 : 11 - r;
    };
    return calc(12) === n[12] && calc(13) === n[13];
  }
  return false;
}

export const SPECIALTIES = ['cabelo', 'barbearia', 'manicure', 'pedicure', 'podologia', 'estetica', 'sobrancelhas', 'maquiagem', 'depilacao', 'massagem'];

export type CompanyInput = {
  tradeName: string; slug: string; kind: 'establishment' | 'autonomous'; specialties: string[];
  phone: string | null; document: string | null; legalName?: string | null; email?: string | null;
};

/** Valida e normaliza os dados de empresa vindos do cliente. */
export function parseCompanyInput(raw: Record<string, unknown>, partial = false): Partial<CompanyInput> {
  const out: Partial<CompanyInput> = {};
  const str = (k: string) => (typeof raw[k] === 'string' ? (raw[k] as string).trim() : undefined);

  const tradeName = str('tradeName');
  if (tradeName !== undefined || !partial) {
    if (!tradeName || tradeName.length < 2 || tradeName.length > 120) throw new BlyError('BLY_INVALID', 'Informe o nome do negócio.');
    out.tradeName = tradeName;
  }
  const slug = str('slug');
  if (slug !== undefined || !partial) {
    const s = slugify(slug ?? '');
    if (!isValidSlug(s)) throw new BlyError('BLY_INVALID', 'Endereço de agendamento inválido. Use de 3 a 48 letras minúsculas, números e hífens.');
    out.slug = s;
  }
  if (!partial || raw.kind !== undefined) {
    if (raw.kind !== 'establishment' && raw.kind !== 'autonomous') throw new BlyError('BLY_INVALID', 'Tipo de negócio inválido.');
    out.kind = raw.kind;
  }
  if (!partial || raw.specialties !== undefined) {
    const list = Array.isArray(raw.specialties) ? raw.specialties.filter((s): s is string => typeof s === 'string' && SPECIALTIES.includes(s)) : [];
    if (list.length === 0) throw new BlyError('BLY_INVALID', 'Selecione ao menos uma especialidade.');
    out.specialties = [...new Set(list)];
  }
  const phone = str('phone');
  if (phone !== undefined || !partial) {
    const d = onlyDigits(phone ?? '');
    if (!isValidPhoneDigits(d)) throw new BlyError('BLY_INVALID', 'Telefone inválido. Inclua o DDD.');
    out.phone = d || null;
  }
  const document = str('document');
  if (document !== undefined || !partial) {
    if (!isValidDocument(document ?? '')) throw new BlyError('BLY_INVALID', 'CPF ou CNPJ inválido.');
    out.document = onlyDigits(document ?? '') || null;
  }
  const legalName = str('legalName');
  if (legalName !== undefined) {
    if (legalName.length > 160) throw new BlyError('BLY_INVALID', 'Razão social muito longa.');
    out.legalName = legalName || null;
  }
  const email = str('email');
  if (email !== undefined) {
    if (email && !isValidEmail(email)) throw new BlyError('BLY_INVALID', 'E-mail inválido.');
    out.email = email.toLowerCase() || null;
  }
  return out;
}

// --------------------------------------------------------- políticas de acesso
/** Quem pode convidar qual perfil. */
export function checkInvite(callerRole: Role, targetRole: unknown): void {
  if (!isRole(targetRole) || targetRole === 'owner') throw new BlyError('BLY_INVALID_ROLE', 'Não é possível convidar com este perfil.');
  if ((targetRole === 'manager' || targetRole === 'finance') && callerRole !== 'owner') {
    throw new BlyError('BLY_FORBIDDEN', 'Somente o proprietário pode convidar gerentes e financeiro.');
  }
}

/** Alteração de perfil/status de um vínculo. */
export function checkUpdateMember(p: {
  callerRole: Role; targetRole: Role; targetStatus: MemberStatus; newRole: Role; newStatus: MemberStatus;
  isSelf: boolean; otherActiveOwners: number;
}): void {
  const privileged = (r: Role) => r === 'owner' || r === 'manager' || r === 'finance';
  if (p.callerRole !== 'owner' && (privileged(p.targetRole) || privileged(p.newRole))) {
    throw new BlyError('BLY_FORBIDDEN', 'Somente o proprietário pode alterar este perfil.');
  }
  if (p.isSelf && p.callerRole !== 'owner' && (p.newRole !== p.targetRole || p.newStatus !== 'active')) {
    throw new BlyError('BLY_SELF_CHANGE', 'Você não pode alterar o próprio perfil de acesso.');
  }
  const losesOwner = p.targetRole === 'owner' && p.targetStatus === 'active' && (p.newRole !== 'owner' || p.newStatus !== 'active');
  if (losesOwner && p.otherActiveOwners === 0) {
    throw new BlyError('BLY_LAST_OWNER', 'A empresa precisa de pelo menos um proprietário ativo.');
  }
}

const OWNER_ONLY_PERMS = ['users.manage', 'billing.manage', 'settings.manage', 'audit.view'];

/** Ajuste individual de permissão (granted null = volta ao padrão). */
export function checkSetPermission(p: {
  callerRole: Role; callerPerms: string[]; targetRole: Role; isSelf: boolean; key: string; granted: boolean | null;
}): void {
  if (!isPermission(p.key)) throw new BlyError('BLY_NOT_FOUND', 'Permissão inexistente.');
  if (p.targetRole === 'owner') throw new BlyError('BLY_FORBIDDEN', 'O proprietário sempre tem acesso total.');
  if (p.callerRole === 'owner') return;
  if (p.isSelf) throw new BlyError('BLY_SELF_CHANGE', 'Você não pode alterar as próprias permissões.');
  if (p.targetRole === 'manager' || p.targetRole === 'finance' || OWNER_ONLY_PERMS.includes(p.key) || (p.granted === true && !p.callerPerms.includes(p.key))) {
    throw new BlyError('BLY_FORBIDDEN', 'Somente o proprietário pode conceder esta permissão.');
  }
}

// --------------------------------------------------------------------- convites
export const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const newInviteToken = () => randomBytes(32).toString('hex'); // 64 caracteres hex
export const hashToken = (token: string) => createHash('sha256').update(token, 'utf8').digest('hex');
export const isTokenShape = (t: unknown): t is string => typeof t === 'string' && /^[a-f0-9]{64}$/.test(t);

export type InvitationState = 'open' | 'used' | 'expired' | 'revoked';
export function invitationState(inv: { acceptedAt?: unknown; revokedAt?: unknown; expiresAtMs: number }, nowMs: number): InvitationState {
  if (inv.revokedAt) return 'revoked';
  if (inv.acceptedAt) return 'used';
  if (inv.expiresAtMs < nowMs) return 'expired';
  return 'open';
}

/** Campos que nunca vão para o registro de auditoria. */
export function redactForAudit(data: Record<string, unknown> | undefined | null): Record<string, unknown> | null {
  if (!data) return null;
  const { tokenHash: _t, perms: _p, ...rest } = data;
  return rest;
}

export function changedKeys(before: Record<string, unknown> | null, after: Record<string, unknown> | null): string[] {
  if (!before || !after) return [];
  // carimbos e cópias desnormalizadas não são mudanças de negócio
  const ignore = new Set(['updatedAt', 'createdAt', 'updatedBy', 'companyName', 'companySlug', 'companyKind', 'nameLower']);
  const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
  return [...keys].filter((k) => !ignore.has(k) && JSON.stringify(before[k]) !== JSON.stringify(after[k])).sort();
}
