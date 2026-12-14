import { describe, expect, it } from 'vitest';
import { PERMISSION_KEYS, ROLE_DEFAULTS } from './catalog.generated';
import {
  BlyError, changedKeys, checkInvite, checkSetPermission, checkUpdateMember, effectivePerms, hasPerm, hashToken,
  invitationState, isTokenShape, newInviteToken, parseCompanyInput, redactForAudit,
} from './domain';

const code = (fn: () => void) => {
  try {
    fn();
    return 'OK';
  } catch (e) {
    return e instanceof BlyError ? e.code : 'OTHER';
  }
};

describe('permissões efetivas', () => {
  it('proprietário tem todas', () => expect(effectivePerms('owner')).toHaveLength(PERMISSION_KEYS.length));
  it('profissional: padrão do perfil', () => {
    expect(effectivePerms('professional')).toEqual([...ROLE_DEFAULTS.professional].sort());
    expect(effectivePerms('professional')).not.toContain('finance.view');
  });
  it('override concede e bloqueia', () => {
    const p = effectivePerms('receptionist', { 'reports.view': true, 'cash.operate': false });
    expect(p).toContain('reports.view');
    expect(p).not.toContain('cash.operate');
  });
  it('override de chave inexistente é ignorado', () => expect(effectivePerms('professional', { 'hack.all': true })).not.toContain('hack.all'));
  it('vínculo suspenso não tem permissão', () => {
    expect(hasPerm({ role: 'owner', status: 'suspended', perms: [] }, 'users.manage')).toBe(false);
    expect(hasPerm(null, 'users.manage')).toBe(false);
    expect(hasPerm({ role: 'professional', status: 'active', perms: ['agenda.view_own'] }, 'agenda.view_own')).toBe(true);
  });
});

describe('convites', () => {
  it('ninguém convida proprietário', () => expect(code(() => checkInvite('owner', 'owner'))).toBe('BLY_INVALID_ROLE'));
  it('perfil inválido', () => expect(code(() => checkInvite('owner', 'admin'))).toBe('BLY_INVALID_ROLE'));
  it('gerente não convida financeiro nem gerente', () => {
    expect(code(() => checkInvite('manager', 'finance'))).toBe('BLY_FORBIDDEN');
    expect(code(() => checkInvite('manager', 'manager'))).toBe('BLY_FORBIDDEN');
  });
  it('gerente convida recepção e profissional', () => {
    expect(code(() => checkInvite('manager', 'receptionist'))).toBe('OK');
    expect(code(() => checkInvite('manager', 'professional'))).toBe('OK');
  });
  it('token: 64 hex, hash determinístico, não reversível', () => {
    const t = newInviteToken();
    expect(isTokenShape(t)).toBe(true);
    expect(hashToken(t)).toBe(hashToken(t));
    expect(hashToken(t)).not.toBe(t);
    expect(isTokenShape('abc')).toBe(false);
  });
  it('estados do convite', () => {
    const now = Date.now();
    expect(invitationState({ expiresAtMs: now + 1000 }, now)).toBe('open');
    expect(invitationState({ expiresAtMs: now - 1 }, now)).toBe('expired');
    expect(invitationState({ expiresAtMs: now + 1000, acceptedAt: 1 }, now)).toBe('used');
    expect(invitationState({ expiresAtMs: now + 1000, revokedAt: 1, acceptedAt: 1 }, now)).toBe('revoked');
  });
});

describe('alterar vínculo', () => {
  const base = { callerRole: 'owner' as const, targetRole: 'professional' as const, targetStatus: 'active' as const, newRole: 'professional' as const, newStatus: 'active' as const, isSelf: false, otherActiveOwners: 1 };
  it('gerente não promove a proprietário', () => expect(code(() => checkUpdateMember({ ...base, callerRole: 'manager', newRole: 'owner' }))).toBe('BLY_FORBIDDEN'));
  it('gerente não suspende o proprietário', () => expect(code(() => checkUpdateMember({ ...base, callerRole: 'manager', targetRole: 'owner', newRole: 'owner', newStatus: 'suspended' }))).toBe('BLY_FORBIDDEN'));
  it('gerente não altera o próprio perfil', () => expect(code(() => checkUpdateMember({ ...base, callerRole: 'manager', targetRole: 'receptionist', newRole: 'professional', isSelf: true }))).toBe('BLY_SELF_CHANGE'));
  it('empresa nunca fica sem proprietário', () => expect(code(() => checkUpdateMember({ ...base, targetRole: 'owner', newRole: 'manager', isSelf: true, otherActiveOwners: 0 }))).toBe('BLY_LAST_OWNER'));
  it('com outro proprietário, pode', () => expect(code(() => checkUpdateMember({ ...base, targetRole: 'owner', newRole: 'manager', otherActiveOwners: 1 }))).toBe('OK'));
  it('gerente suspende profissional', () => expect(code(() => checkUpdateMember({ ...base, callerRole: 'manager', newStatus: 'suspended' }))).toBe('OK'));
});

describe('ajuste de permissão', () => {
  const base = { callerRole: 'owner' as const, callerPerms: [] as string[], targetRole: 'professional' as const, isSelf: false, key: 'finance.view', granted: true as boolean | null };
  it('proprietário concede qualquer permissão', () => expect(code(() => checkSetPermission(base))).toBe('OK'));
  it('não restringe o proprietário', () => expect(code(() => checkSetPermission({ ...base, targetRole: 'owner' }))).toBe('BLY_FORBIDDEN'));
  it('permissão inexistente', () => expect(code(() => checkSetPermission({ ...base, key: 'x.y' }))).toBe('BLY_NOT_FOUND'));
  it('gerente não concede o que não tem', () => expect(code(() => checkSetPermission({ ...base, callerRole: 'manager', callerPerms: ['agenda.view_all'] }))).toBe('BLY_FORBIDDEN'));
  it('gerente nunca concede users.manage', () => expect(code(() => checkSetPermission({ ...base, callerRole: 'manager', callerPerms: ['users.manage'], key: 'users.manage' }))).toBe('BLY_FORBIDDEN'));
  it('gerente não altera as próprias', () => expect(code(() => checkSetPermission({ ...base, callerRole: 'manager', isSelf: true, key: 'agenda.view_all' }))).toBe('BLY_SELF_CHANGE'));
  it('gerente concede o que tem a um profissional', () => expect(code(() => checkSetPermission({ ...base, callerRole: 'manager', callerPerms: ['agenda.view_all'], key: 'agenda.view_all' }))).toBe('OK'));
  it('gerente pode bloquear permissão de profissional', () => expect(code(() => checkSetPermission({ ...base, callerRole: 'manager', key: 'services.view', granted: false }))).toBe('OK'));
});

describe('dados da empresa', () => {
  it('normaliza e valida', () => {
    const r = parseCompanyInput({ tradeName: ' Salão Bela ', slug: 'Salão Bela', kind: 'establishment', specialties: ['cabelo', 'cabelo', 'hack'], phone: '(11) 99999-0000', document: '529.982.247-25' });
    expect(r).toMatchObject({ tradeName: 'Salão Bela', slug: 'salao-bela', specialties: ['cabelo'], phone: '11999990000', document: '52998224725' });
  });
  it('recusa documento inválido, sem especialidade, tipo inválido', () => {
    const ok = { tradeName: 'Salão', slug: 'salao', kind: 'establishment', specialties: ['cabelo'] };
    expect(code(() => parseCompanyInput({ ...ok, document: '111.111.111-11' }))).toBe('BLY_INVALID');
    expect(code(() => parseCompanyInput({ ...ok, specialties: [] }))).toBe('BLY_INVALID');
    expect(code(() => parseCompanyInput({ ...ok, kind: 'marketplace' }))).toBe('BLY_INVALID');
  });
  it('atualização parcial só valida o que veio', () => expect(parseCompanyInput({ tradeName: 'Novo nome' }, true)).toEqual({ tradeName: 'Novo nome' }));
});

describe('auditoria', () => {
  it('não registra hash de convite nem permissões calculadas', () => {
    expect(redactForAudit({ email: 'a@b.c', tokenHash: 'x', perms: ['a'] })).toEqual({ email: 'a@b.c' });
  });
  it('ignora carimbos e cópias desnormalizadas', () => {
    expect(changedKeys({ name: 'A', updatedAt: 1, companyName: 'X' }, { name: 'A', updatedAt: 2, companyName: 'Y' })).toEqual([]);
    expect(changedKeys({ role: 'professional' }, { role: 'manager' })).toEqual(['role']);
  });
});
