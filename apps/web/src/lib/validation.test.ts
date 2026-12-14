import { describe, expect, it } from 'vitest';
import { isValidDocument, isValidSlug, passwordProblem, safeNext, slugify } from './validation';
import { canSee, navFor } from './nav';
import { friendlyError } from './errors';

describe('slug', () => {
  it('normaliza nomes com acento e espaços', () => {
    expect(slugify('  Salão Bela Star & Cia  ')).toBe('salao-bela-star-cia');
    expect(isValidSlug(slugify('Salão Bela Star'))).toBe(true);
  });
  it('recusa slugs inválidos', () => {
    expect(isValidSlug('-abc')).toBe(false);
    expect(isValidSlug('a')).toBe(false);
    expect(isValidSlug('ABC')).toBe(false);
  });
});

describe('documento', () => {
  it('aceita CPF e CNPJ válidos e vazio', () => {
    expect(isValidDocument('529.982.247-25')).toBe(true);
    expect(isValidDocument('11.222.333/0001-81')).toBe(true);
    expect(isValidDocument('')).toBe(true);
  });
  it('recusa dígitos verificadores errados e sequências', () => {
    expect(isValidDocument('529.982.247-24')).toBe(false);
    expect(isValidDocument('111.111.111-11')).toBe(false);
    expect(isValidDocument('123')).toBe(false);
  });
});

describe('senha e redirecionamento', () => {
  it('exige 8 caracteres com letras e números', () => {
    expect(passwordProblem('abc')).not.toBeNull();
    expect(passwordProblem('abcdefgh')).not.toBeNull();
    expect(passwordProblem('blyse2026')).toBeNull();
  });
  it('bloqueia redirecionamento para fora do site', () => {
    expect(safeNext('https://malicioso.com')).toBe('/empresas');
    expect(safeNext('//malicioso.com')).toBe('/empresas');
    expect(safeNext('/app/123')).toBe('/app/123');
  });
});

describe('menu por permissão', () => {
  const items = navFor('c1');
  it('tem as 20 áreas do painel', () => expect(items).toHaveLength(20));
  it('profissional não vê financeiro', () => {
    const perms = new Set(['agenda.view_own', 'services.view', 'commissions.view_own']);
    expect(canSee(items.find((i) => i.key === 'financeiro')!, (k) => perms.has(k))).toBe(false);
    expect(canSee(items.find((i) => i.key === 'agenda')!, (k) => perms.has(k))).toBe(true);
    expect(canSee(items.find((i) => i.key === 'comissoes')!, (k) => perms.has(k))).toBe(true);
  });
});

describe('mensagens de erro', () => {
  it('usa a mensagem das Functions para regras BLY_', () => {
    expect(friendlyError({ code: 'functions/failed-precondition', message: 'Este convite expirou.', details: { code: 'BLY_INVITE_EXPIRED' } })).toBe('Este convite expirou.');
  });
  it('traduz permissão negada e credenciais', () => {
    expect(friendlyError({ code: 'permission-denied', message: 'Missing or insufficient permissions.' })).toMatch(/permissão/);
    expect(friendlyError({ code: 'auth/invalid-credential' })).toBe('E-mail ou senha incorretos.');
  });
  it('erro desconhecido usa a mensagem padrão', () => {
    expect(friendlyError({ code: 'functions/internal', message: 'stack trace' })).toBe('Não foi possível concluir. Tente novamente. (código: internal)');
  });
});
