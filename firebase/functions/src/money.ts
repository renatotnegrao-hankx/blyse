/**
 * Regras puras do financeiro (Fase 3). Todo valor em centavos inteiros: nunca ponto flutuante.
 * Sem acesso a banco — testado em money.test.ts.
 */
import { BlyError } from './domain';

export const METHODS = ['cash', 'pix', 'debit', 'credit', 'transfer', 'other'] as const;
export type Method = (typeof METHODS)[number];
export const isMethod = (v: unknown): v is Method => typeof v === 'string' && (METHODS as readonly string[]).includes(v);

export const MAX_CENTS = 100_000_000_00; // R$ 100 milhões: teto de sanidade

/** Valor em centavos vindo do cliente: inteiro, >= 0 (ou > 0) e dentro do teto. */
export function cents(v: unknown, opts: { positive?: boolean } = {}): number {
  const n = typeof v === 'number' ? v : Number.NaN;
  if (!Number.isInteger(n) || n < 0 || n > MAX_CENTS || (opts.positive && n === 0)) {
    throw new BlyError('BLY_INVALID', 'Valor inválido.');
  }
  return n;
}

/** Percentual de comissão (0–100, até 2 casas) ou null quando não definido. */
export function pctOrNull(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0 || n > 100) throw new BlyError('BLY_INVALID', 'Use um percentual entre 0 e 100.');
  return Math.round(n * 100) / 100;
}

/**
 * Divide `total` proporcionalmente aos pesos pelo método do maior resto:
 * as partes sempre somam exatamente `total` (nenhum centavo some ou aparece).
 */
export function allocate(total: number, weights: number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  if (weights.length === 0) return [];
  if (sum <= 0) {
    const out = weights.map(() => 0);
    out[0] = total;
    return out;
  }
  const raw = weights.map((w) => (total * w) / sum);
  const out = raw.map((r) => Math.floor(r));
  let rest = total - out.reduce((a, b) => a + b, 0);
  const order = raw.map((r, i) => ({ i, frac: r - Math.floor(r) })).sort((a, b) => b.frac - a.frac || a.i - b.i);
  for (let k = 0; rest > 0; k = (k + 1) % order.length, rest--) out[order[k]!.i]! += 1;
  return out;
}

export type CommissionRules = { defaultPct?: number | null; overrides?: Record<string, number> } | null | undefined;

/** Regra do percentual: exceção do profissional para o serviço > percentual do serviço > padrão do profissional > 0. */
export function commissionPctFor(serviceId: string, servicePct: number | null | undefined, rules: CommissionRules): number {
  const o = rules?.overrides?.[serviceId];
  if (typeof o === 'number') return o;
  if (typeof servicePct === 'number') return servicePct;
  if (typeof rules?.defaultPct === 'number') return rules.defaultPct;
  return 0;
}

export const commissionOf = (baseCents: number, pct: number) => Math.round((baseCents * pct) / 100);

export type CheckoutItem = { serviceId: string; name: string; priceCents: number; commissionPct: number };
export type Payment = { method: Method; amountCents: number };

/** Fecha a conta do atendimento: desconto rateado por item, comissão sobre o valor líquido, pagamentos conferidos. */
export function computeCheckout(items: CheckoutItem[], discountCents: number, payments: Payment[]) {
  if (items.length === 0) throw new BlyError('BLY_INVALID', 'Nenhum serviço para cobrar.');
  const subtotalCents = items.reduce((a, i) => a + i.priceCents, 0);
  if (discountCents > subtotalCents) throw new BlyError('BLY_INVALID', 'O desconto não pode ser maior que o total.');
  const totalCents = subtotalCents - discountCents;
  const discounts = allocate(discountCents, items.map((i) => i.priceCents));
  const lines = items.map((i, k) => {
    const netCents = i.priceCents - discounts[k]!;
    return { ...i, discountCents: discounts[k]!, netCents, commissionCents: commissionOf(netCents, i.commissionPct) };
  });
  const clean = payments.filter((p) => p.amountCents > 0);
  if (totalCents > 0 && clean.length === 0) throw new BlyError('BLY_INVALID', 'Informe a forma de pagamento.');
  const paid = clean.reduce((a, p) => a + p.amountCents, 0);
  if (paid !== totalCents) {
    throw new BlyError('BLY_PAYMENT_MISMATCH', `A soma dos pagamentos (${brl(paid)}) é diferente do total (${brl(totalCents)}).`);
  }
  return { lines, subtotalCents, discountCents, totalCents, payments: clean };
}

export function parsePayments(raw: unknown): Payment[] {
  if (!Array.isArray(raw) || raw.length > 6) throw new BlyError('BLY_INVALID', 'Formas de pagamento inválidas.');
  return raw.map((p) => {
    const o = (p ?? {}) as Record<string, unknown>;
    if (!isMethod(o.method)) throw new BlyError('BLY_INVALID', 'Forma de pagamento inválida.');
    return { method: o.method, amountCents: cents(o.amountCents) };
  });
}

/** Totais por forma de pagamento e o dinheiro esperado na gaveta. */
export function cashSummary(openingCents: number, movements: { method?: string | null; amountCents: number }[]) {
  const byMethod: Record<string, number> = {};
  for (const m of movements) {
    const k = m.method ?? 'cash';
    byMethod[k] = (byMethod[k] ?? 0) + m.amountCents;
  }
  return { byMethod, expectedCashCents: openingCents + (byMethod.cash ?? 0) };
}

export function brl(c: number) {
  const neg = c < 0;
  const abs = Math.abs(c);
  const s = `${Math.floor(abs / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')},${String(abs % 100).padStart(2, '0')}`;
  return `${neg ? '-' : ''}R$ ${s}`;
}

export const EXPENSE_CATEGORIES = ['aluguel', 'salarios', 'comissoes', 'produtos', 'fornecedores', 'energia_agua', 'internet_telefone', 'impostos', 'marketing', 'manutencao', 'taxas_cartao', 'outros'] as const;
export const INCOME_CATEGORIES = ['servicos', 'produtos', 'pacotes', 'outros'] as const;
export function checkCategory(kind: 'income' | 'expense', cat: unknown): string {
  const list: readonly string[] = kind === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
  if (typeof cat !== 'string' || !list.includes(cat)) throw new BlyError('BLY_INVALID', 'Categoria inválida.');
  return cat;
}
