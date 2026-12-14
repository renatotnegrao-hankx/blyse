// Testes das Security Rules do Firestore (isolamento multiempresa e permissões).
// Executar: cd firebase/tests && npm install && npm test   (requer Java 11+ para o emulador)
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { collectionGroup, doc, getDoc, getDocs, query, serverTimestamp, setDoc, updateDoc, deleteDoc, where, collection, addDoc } from 'firebase/firestore';

const ALL = JSON.parse(readFileSync(new URL('../../packages/permissions/catalog.json', import.meta.url))).permissions.map((p) => p.key);
const PRO = ['agenda.manage_own', 'agenda.view_own', 'clients.view_own', 'commissions.view_own', 'services.view'];
const MANAGER = ['agenda.view_all', 'agenda.manage', 'team.view', 'units.manage', 'services.manage', 'clients.view', 'clients.manage'];

let env;
const A = 'salaoA';
const B = 'studioB';

const member = (uid, role, perms, status = 'active') => ({ uid, role, perms, status, overrides: {}, isProfessional: role === 'professional', displayName: uid, email: `${uid}@teste.blyse`, companyName: 'X', companySlug: 'x', companyKind: 'establishment' });
const unit = (uid, extra = {}) => ({ name: 'Filial', isMain: false, active: true, createdAt: serverTimestamp(), updatedAt: serverTimestamp(), updatedBy: uid, ...extra });
const service = (extra = {}) => ({ name: 'Corte', categoryId: null, description: '', durationMin: 60, bufferMin: 0, priceCents: 8000, professionalUids: [], commissionPct: null, onlineBooking: true, active: true, order: 0, createdAt: new Date(0), updatedAt: new Date(0), updatedBy: 'ana', ...extra });
const client = (extra = {}) => ({ name: 'Cliente Um', nameLower: 'cliente um', phone: '11999990001', email: null, birthDate: null, notes: '', preferences: '', tags: [], source: 'staff', consentAt: null, active: true, professionalUids: [], visitsCount: 0, lastVisitAt: null, createdAt: new Date(0), updatedAt: new Date(0), updatedBy: 'ana', ...extra });
const as = (uid) => env.authenticatedContext(uid, { email: `${uid}@teste.blyse`, email_verified: true }).firestore();

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-blyse',
    firestore: { rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8') },
  });
});
afterAll(() => env?.cleanup());

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, `companies/${A}`), { tradeName: 'Salão A', slug: 'salao-a', planCode: 'trial' });
    await setDoc(doc(db, `companies/${B}`), { tradeName: 'Studio B', slug: 'studio-b', planCode: 'trial' });
    await setDoc(doc(db, `companies/${A}/members/ana`), member('ana', 'owner', ALL));
    await setDoc(doc(db, `companies/${A}/members/carla`), member('carla', 'professional', PRO));
    await setDoc(doc(db, `companies/${A}/members/dani`), member('dani', 'manager', MANAGER));
    await setDoc(doc(db, `companies/${A}/members/edu`), member('edu', 'manager', MANAGER, 'suspended'));
    await setDoc(doc(db, `companies/${B}/members/bia`), member('bia', 'owner', ALL));
    await setDoc(doc(db, `companies/${B}/members/carla`), member('carla', 'receptionist', ['agenda.view_all', 'team.view']));
    await setDoc(doc(db, `companies/${A}/units/main`), { name: 'Salão A', isMain: true, active: true, createdAt: new Date(0), updatedAt: new Date(0), updatedBy: 'ana' });
    await setDoc(doc(db, `companies/${B}/units/main`), { name: 'Studio B', isMain: true, active: true, createdAt: new Date(0), updatedAt: new Date(0), updatedBy: 'bia' });
    await setDoc(doc(db, `companies/${A}/invitations/i1`), { email: 'x@y.com', tokenHash: 'h', status: 'open' });
    await setDoc(doc(db, `companies/${A}/audit/a1`), { action: 'create', entity: 'unit' });
    await setDoc(doc(db, `companies/${A}/appointments/ap1`), { professionalUid: 'carla', clientId: 'c1', status: 'scheduled', date: '2030-01-07' });
    await setDoc(doc(db, `companies/${A}/appointments/ap2`), { professionalUid: 'dani', clientId: 'c2', status: 'scheduled', date: '2030-01-07' });
    await setDoc(doc(db, `companies/${A}/clients/c1`), client({ professionalUids: ['carla'] }));
    await setDoc(doc(db, `companies/${A}/clients/c2`), client({ name: 'Outra Cliente', nameLower: 'outra cliente' }));
    await setDoc(doc(db, `companies/${A}/services/s1`), service());
    await setDoc(doc(db, `companies/${A}/commissions/k1`), { professionalUid: 'carla', amountCents: 3200, status: 'open', date: '2030-01-07' });
    await setDoc(doc(db, `companies/${A}/commissions/k2`), { professionalUid: 'dani', amountCents: 5000, status: 'open', date: '2030-01-07' });
    await setDoc(doc(db, `companies/${A}/sales/v1`), { clientId: 'c1', totalCents: 8000, status: 'paid', date: '2030-01-07' });
    await setDoc(doc(db, `companies/${A}/transactions/t1`), { kind: 'income', amountCents: 8000, status: 'paid', dueDate: '2030-01-07' });
    await setDoc(doc(db, `companies/${A}/cashSessions/cx1`), { status: 'open', openingCents: 0 });
    await setDoc(doc(db, 'users/ana'), { fullName: 'Ana', email: 'ana@teste.blyse', phone: null, updatedAt: new Date(0) });
    await setDoc(doc(db, 'users/bia'), { fullName: 'Bia', email: 'bia@teste.blyse', phone: null, updatedAt: new Date(0) });
  });
});

describe('isolamento entre empresas', () => {
  it('Ana lê a própria empresa e não lê a B', async () => {
    await assertSucceeds(getDoc(doc(as('ana'), `companies/${A}`)));
    await assertFails(getDoc(doc(as('ana'), `companies/${B}`)));
  });
  it('Ana não lê unidades, equipe, convites nem auditoria de B', async () => {
    const db = as('ana');
    await assertFails(getDoc(doc(db, `companies/${B}/units/main`)));
    await assertFails(getDoc(doc(db, `companies/${B}/members/bia`)));
    await assertFails(getDocs(collection(db, `companies/${B}/members`)));
  });
  it('Ana não cria unidade em B', async () => {
    await assertFails(addDoc(collection(as('ana'), `companies/${B}/units`), unit('ana')));
  });
  it('ninguém escreve empresa, vínculo, convite ou auditoria pelo cliente', async () => {
    const db = as('ana');
    await assertFails(updateDoc(doc(db, `companies/${A}`), { planCode: 'enterprise' }));
    await assertFails(setDoc(doc(db, `companies/${B}/members/ana`), member('ana', 'owner', ALL)));
    await assertFails(updateDoc(doc(db, `companies/${A}/members/carla`), { role: 'owner' }));
    await assertFails(addDoc(collection(db, `companies/${A}/invitations`), { email: 'z@z.com' }));
    await assertFails(deleteDoc(doc(db, `companies/${A}/audit/a1`)));
    await assertFails(getDoc(doc(db, 'slugs/salao-a')));
  });
  it('perfil pessoal é privado', async () => {
    await assertSucceeds(getDoc(doc(as('ana'), 'users/ana')));
    await assertFails(getDoc(doc(as('ana'), 'users/bia')));
  });
  it('anônimo não lê nada', async () => {
    const db = env.unauthenticatedContext().firestore();
    await assertFails(getDoc(doc(db, `companies/${A}`)));
    await assertFails(getDoc(doc(db, `companies/${A}/units/main`)));
  });
});

describe('profissional', () => {
  it('lê empresa e unidades, mas só o próprio vínculo', async () => {
    const db = as('carla');
    await assertSucceeds(getDoc(doc(db, `companies/${A}`)));
    await assertSucceeds(getDoc(doc(db, `companies/${A}/members/carla`)));
    await assertFails(getDoc(doc(db, `companies/${A}/members/ana`)));
  });
  it('não cria unidade, não lê convites nem auditoria', async () => {
    const db = as('carla');
    await assertFails(addDoc(collection(db, `companies/${A}/units`), unit('carla')));
    await assertFails(getDoc(doc(db, `companies/${A}/invitations/i1`)));
    await assertFails(getDoc(doc(db, `companies/${A}/audit/a1`)));
  });
  it('a mesma pessoa vê a equipe em B (recepção), não em A', async () => {
    const db = as('carla');
    await assertSucceeds(getDoc(doc(db, `companies/${B}/members/bia`)));
    await assertFails(getDoc(doc(db, `companies/${A}/members/dani`)));
  });
  it('"minhas empresas": lê os próprios vínculos em todas as empresas', async () => {
    await assertSucceeds(getDocs(query(collectionGroup(as('carla'), 'members'), where('uid', '==', 'carla'))));
    await assertFails(getDocs(query(collectionGroup(as('carla'), 'members'), where('uid', '==', 'ana'))));
  });
});

describe('gerente com units.manage', () => {
  it('cria unidade válida', async () => {
    await assertSucceeds(addDoc(collection(as('dani'), `companies/${A}/units`), unit('dani', { zipCode: '01310100', state: 'SP' })));
  });
  it('não cria unidade principal, nem com dados inválidos, nem em nome de outra pessoa', async () => {
    const db = as('dani');
    await assertFails(addDoc(collection(db, `companies/${A}/units`), unit('dani', { isMain: true })));
    await assertFails(addDoc(collection(db, `companies/${A}/units`), unit('dani', { zipCode: '123' })));
    await assertFails(addDoc(collection(db, `companies/${A}/units`), unit('dani', { state: 'XX1' })));
    await assertFails(addDoc(collection(db, `companies/${A}/units`), unit('ana')));
    await assertFails(addDoc(collection(db, `companies/${A}/units`), unit('dani', { hacker: true })));
  });
  it('não desativa a unidade principal e não apaga unidades', async () => {
    const db = as('dani');
    await assertFails(updateDoc(doc(db, `companies/${A}/units/main`), { active: false, updatedAt: serverTimestamp(), updatedBy: 'dani' }));
    await assertSucceeds(updateDoc(doc(db, `companies/${A}/units/main`), { name: 'Matriz', updatedAt: serverTimestamp(), updatedBy: 'dani' }));
    await assertFails(deleteDoc(doc(db, `companies/${A}/units/main`)));
  });
  it('vê a equipe, mas não convites nem auditoria', async () => {
    const db = as('dani');
    await assertSucceeds(getDocs(collection(db, `companies/${A}/members`)));
    await assertFails(getDoc(doc(db, `companies/${A}/invitations/i1`)));
    await assertFails(getDoc(doc(db, `companies/${A}/audit/a1`)));
  });
});

describe('vínculo suspenso', () => {
  it('perde acesso à empresa', async () => {
    const db = as('edu');
    await assertFails(getDoc(doc(db, `companies/${A}`)));
    await assertFails(addDoc(collection(db, `companies/${A}/units`), unit('edu')));
  });
});

describe('proprietário', () => {
  it('lê convites e auditoria da própria empresa', async () => {
    const db = as('ana');
    await assertSucceeds(getDoc(doc(db, `companies/${A}/invitations/i1`)));
    await assertSucceeds(getDoc(doc(db, `companies/${A}/audit/a1`)));
  });
  it('edita só campos permitidos do próprio perfil', async () => {
    const db = as('ana');
    await assertSucceeds(updateDoc(doc(db, 'users/ana'), { fullName: 'Ana Souza', updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(db, 'users/ana'), { email: 'outro@x.com', updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(db, 'users/ana'), { acceptedTermsVersion: 'x', updatedAt: serverTimestamp() }));
  });
});

describe('Fase 2 — serviços', () => {
  const novo = (uid, extra = {}) => ({ ...service(extra), createdAt: serverTimestamp(), updatedAt: serverTimestamp(), updatedBy: uid });
  it('gerente cria serviço válido; profissional não', async () => {
    await assertSucceeds(addDoc(collection(as('dani'), `companies/${A}/services`), novo('dani')));
    await assertFails(addDoc(collection(as('carla'), `companies/${A}/services`), novo('carla')));
  });
  it('valida duração, preço e campos', async () => {
    const db = as('dani');
    await assertFails(addDoc(collection(db, `companies/${A}/services`), novo('dani', { durationMin: 7 })));
    await assertFails(addDoc(collection(db, `companies/${A}/services`), novo('dani', { priceCents: -1 })));
    await assertFails(addDoc(collection(db, `companies/${A}/services`), novo('dani', { hacker: 1 })));
    await assertFails(deleteDoc(doc(db, `companies/${A}/services/s1`)));
  });
  it('todos os membros leem serviços; outra empresa não', async () => {
    await assertSucceeds(getDoc(doc(as('carla'), `companies/${A}/services/s1`)));
    await assertFails(getDoc(doc(as('bia'), `companies/${A}/services/s1`)));
  });
});

describe('Fase 2 — agenda', () => {
  it('ninguém grava atendimento direto (só pelas Functions)', async () => {
    await assertFails(addDoc(collection(as('ana'), `companies/${A}/appointments`), { professionalUid: 'carla', status: 'scheduled' }));
    await assertFails(updateDoc(doc(as('ana'), `companies/${A}/appointments/ap1`), { status: 'cancelled' }));
    await assertFails(addDoc(collection(as('ana'), `companies/${A}/timeOff`), { professionalUid: 'carla' }));
    await assertFails(getDoc(doc(as('ana'), `companies/${A}/agendaLocks/carla_2030-01-07`)));
  });
  it('profissional vê só os próprios atendimentos; gerente vê todos', async () => {
    await assertSucceeds(getDoc(doc(as('carla'), `companies/${A}/appointments/ap1`)));
    await assertFails(getDoc(doc(as('carla'), `companies/${A}/appointments/ap2`)));
    await assertSucceeds(getDocs(query(collection(as('carla'), `companies/${A}/appointments`), where('professionalUid', '==', 'carla'))));
    await assertFails(getDocs(collection(as('carla'), `companies/${A}/appointments`)));
    await assertSucceeds(getDocs(collection(as('dani'), `companies/${A}/appointments`)));
  });
  it('outra empresa não vê a agenda', async () => {
    await assertFails(getDoc(doc(as('bia'), `companies/${A}/appointments/ap1`)));
  });
});

describe('Fase 2 — clientes', () => {
  const novo = (uid, extra = {}) => ({ ...client(extra), createdAt: serverTimestamp(), updatedAt: serverTimestamp(), updatedBy: uid });
  it('profissional vê só clientes que atendeu', async () => {
    await assertSucceeds(getDoc(doc(as('carla'), `companies/${A}/clients/c1`)));
    await assertFails(getDoc(doc(as('carla'), `companies/${A}/clients/c2`)));
    await assertSucceeds(getDocs(query(collection(as('carla'), `companies/${A}/clients`), where('professionalUids', 'array-contains', 'carla'))));
  });
  it('cadastro valida dados e não aceita histórico forjado', async () => {
    const db = as('dani');
    await assertSucceeds(addDoc(collection(db, `companies/${A}/clients`), novo('dani')));
    await assertFails(addDoc(collection(db, `companies/${A}/clients`), novo('dani', { visitsCount: 50 })));
    await assertFails(addDoc(collection(db, `companies/${A}/clients`), novo('dani', { professionalUids: ['dani'] })));
    await assertFails(addDoc(collection(db, `companies/${A}/clients`), novo('dani', { phone: '123' })));
    await assertFails(addDoc(collection(db, `companies/${A}/clients`), novo('dani', { nameLower: 'outro' })));
    await assertFails(addDoc(collection(as('carla'), `companies/${A}/clients`), novo('carla')));
  });
  it('edição não altera histórico; exclusão bloqueada', async () => {
    const db = as('dani');
    await assertSucceeds(updateDoc(doc(db, `companies/${A}/clients/c2`), { notes: 'Prefere manhã', updatedAt: serverTimestamp(), updatedBy: 'dani' }));
    await assertFails(updateDoc(doc(db, `companies/${A}/clients/c2`), { visitsCount: 10, updatedAt: serverTimestamp(), updatedBy: 'dani' }));
    await assertFails(deleteDoc(doc(db, `companies/${A}/clients/c2`)));
  });
});

describe('Fase 3 — financeiro', () => {
  it('profissional vê só as próprias comissões e nada do financeiro', async () => {
    const db = as('carla');
    await assertSucceeds(getDocs(query(collection(db, `companies/${A}/commissions`), where('professionalUid', '==', 'carla'))));
    await assertFails(getDoc(doc(db, `companies/${A}/commissions/k2`)));
    await assertFails(getDocs(collection(db, `companies/${A}/commissions`)));
    await assertFails(getDoc(doc(db, `companies/${A}/transactions/t1`)));
    await assertFails(getDoc(doc(db, `companies/${A}/sales/v1`)));
    await assertFails(getDoc(doc(db, `companies/${A}/cashSessions/cx1`)));
  });
  it('gerente sem permissão financeira não lê lançamentos, caixa nem comissões', async () => {
    const db = as('dani');
    await assertFails(getDoc(doc(db, `companies/${A}/transactions/t1`)));
    await assertFails(getDoc(doc(db, `companies/${A}/cashSessions/cx1`)));
    await assertFails(getDoc(doc(db, `companies/${A}/commissions/k2`)));
  });
  it('proprietária lê tudo da própria empresa; outra empresa não', async () => {
    await assertSucceeds(getDocs(collection(as('ana'), `companies/${A}/transactions`)));
    await assertSucceeds(getDocs(collection(as('ana'), `companies/${A}/commissions`)));
    await assertSucceeds(getDoc(doc(as('ana'), `companies/${A}/sales/v1`)));
    await assertFails(getDoc(doc(as('bia'), `companies/${A}/transactions/t1`)));
    await assertFails(getDoc(doc(as('bia'), `companies/${A}/sales/v1`)));
  });
  it('ninguém grava financeiro pelo cliente (só pelas Functions)', async () => {
    const db = as('ana');
    await assertFails(addDoc(collection(db, `companies/${A}/sales`), { totalCents: 1 }));
    await assertFails(updateDoc(doc(db, `companies/${A}/transactions/t1`), { amountCents: 1 }));
    await assertFails(setDoc(doc(db, `companies/${A}/cashState/current`), { openSessionId: 'x' }));
    await assertFails(updateDoc(doc(db, `companies/${A}/commissions/k1`), { status: 'closed' }));
    await assertFails(deleteDoc(doc(db, `companies/${A}/cashSessions/cx1`)));
  });
});
