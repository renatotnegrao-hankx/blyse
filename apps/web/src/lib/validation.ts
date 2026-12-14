/** Validações puras compartilhadas pelos formulários (testadas em validation.test.ts). */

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

export function isValidSlug(slug: string): boolean {
  return /^[a-z0-9](?:[a-z0-9-]{1,46}[a-z0-9])$/.test(slug);
}

export function isValidEmail(email: string): boolean {
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim());
}

export function onlyDigits(v: string): string {
  return v.replace(/\D/g, '');
}

/** CPF (11) ou CNPJ (14) com dígitos verificadores válidos. Vazio é aceito (campo opcional). */
export function isValidDocument(raw: string): boolean {
  const d = onlyDigits(raw);
  if (d.length === 0) return true;
  if (/^(\d)\1+$/.test(d)) return false;
  if (d.length === 11) {
    const calc = (len: number) => {
      let sum = 0;
      for (let i = 0; i < len; i++) sum += Number(d[i]) * (len + 1 - i);
      const r = (sum * 10) % 11;
      return r === 10 ? 0 : r;
    };
    return calc(9) === Number(d[9]) && calc(10) === Number(d[10]);
  }
  if (d.length === 14) {
    const calc = (len: number) => {
      const w = len === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
      const sum = w.reduce((acc, wi, i) => acc + wi * Number(d[i]), 0);
      const r = sum % 11;
      return r < 2 ? 0 : 11 - r;
    };
    return calc(12) === Number(d[12]) && calc(13) === Number(d[13]);
  }
  return false;
}

export function isValidPhone(v: string): boolean {
  const d = onlyDigits(v);
  return d.length === 0 || (d.length >= 10 && d.length <= 13);
}

/** Senha: mínimo 8 caracteres, com letra e número. */
export function passwordProblem(pw: string): string | null {
  if (pw.length < 8) return 'Use pelo menos 8 caracteres.';
  if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) return 'Use letras e números.';
  return null;
}

/** Evita redirecionamento aberto: só caminhos internos. */
export function safeNext(next: string | null | undefined, fallback = '/empresas'): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) return fallback;
  return next;
}
