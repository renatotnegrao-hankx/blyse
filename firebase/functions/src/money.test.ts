import { describe, expect, it } from 'vitest';
import { BlyError } from './domain';
import { allocate, brl, cashSummary, cents, commissionPctFor, computeCheckout, parsePayments, pctOrNull } from './money';

const code = (fn: () => unknown) => { try { fn(); return 'OK'; } catch (e) { return e instanceof BlyError ? e.code : String(e); } };

describe('centavos e percentuais', () => {
  it('aceita só inteiros não negativos', () => {
    expect(cents(0)).toBe(0);
    expect(cents(1999)).toBe(1999);
    expect(code(() => cents(10.5))).toBe('BLY_INVALID');
    expect(code(() => cents(-1))).toBe('BLY_INVALID');
    expect(code(() => cents('100'))).toBe('BLY_INVALID');
    expect(code(() => cents(0, { positive: true }))).toBe('BLY_INVALID');
  });
  it('percentual de 0 a 100 com 2 casas', () => {
    expect(pctOrNull('')).toBeNull();
    expect(pctOrNull(40)).toBe(40);
    expect(pctOrNull('33.333')).toBe(33.33);
    expect(code(() => pctOrNull(101))).toBe('BLY_INVALID');
  });
  it('formata em reais', () => {
    expect(brl(123456)).toBe('R$ 1.234,56');
    expect(brl(-5)).toBe('-R$ 0,05');
  });
});

describe('rateio pelo maior resto', () => {
  it('as partes sempre somam o total', () => {
    for (const [total, w] of [[100, [1, 1, 1]], [1, [5, 5]], [999, [8000, 25000, 1]], [0, [1, 2]], [7, [0, 0]]] as [number, number[]][]) {
      const parts = allocate(total, w);
      expect(parts.reduce((a, b) => a + b, 0)).toBe(total);
      expect(parts.every((p) => p >= 0)).toBe(true);
    }
    expect(allocate(100, [1, 1, 1])).toEqual([34, 33, 33]);
  });
});

describe('regra de comissão', () => {
  it('exceção do profissional > serviço > padrão do profissional > 0', () => {
    const rules = { defaultPct: 30, overrides: { color: 50 } };
    expect(commissionPctFor('color', 40, rules)).toBe(50);
    expect(commissionPctFor('corte', 40, rules)).toBe(40);
    expect(commissionPctFor('corte', null, rules)).toBe(30);
    expect(commissionPctFor('corte', undefined, null)).toBe(0);
    expect(commissionPctFor('corte', 0, rules)).toBe(0); // 0% no serviço é uma escolha, não "vazio"
  });
});

describe('fechamento da conta', () => {
  const items = [
    { serviceId: 'corte', name: 'Corte', priceCents: 8000, commissionPct: 40 },
    { serviceId: 'color', name: 'Coloração', priceCents: 25000, commissionPct: 50 },
  ];
  it('rateia o desconto e calcula comissão sobre o líquido', () => {
    const r = computeCheckout(items, 3300, [{ method: 'pix', amountCents: 29700 }]);
    expect(r.totalCents).toBe(29700);
    expect(r.lines.map((l) => l.discountCents)).toEqual([800, 2500]);
    expect(r.lines.map((l) => l.commissionCents)).toEqual([2880, 11250]);
    expect(r.lines.reduce((a, l) => a + l.netCents, 0)).toBe(29700);
  });
  it('aceita pagamento dividido e recusa soma diferente', () => {
    expect(computeCheckout(items, 0, [{ method: 'cash', amountCents: 10000 }, { method: 'credit', amountCents: 23000 }]).payments).toHaveLength(2);
    expect(code(() => computeCheckout(items, 0, [{ method: 'cash', amountCents: 100 }]))).toBe('BLY_PAYMENT_MISMATCH');
    expect(code(() => computeCheckout(items, 40000, [{ method: 'cash', amountCents: 0 }]))).toBe('BLY_INVALID');
    expect(code(() => computeCheckout([], 0, []))).toBe('BLY_INVALID');
  });
  it('cortesia (total zero) não exige pagamento', () => {
    expect(computeCheckout(items, 33000, []).totalCents).toBe(0);
  });
  it('valida as formas de pagamento', () => {
    expect(code(() => parsePayments([{ method: 'bitcoin', amountCents: 1 }]))).toBe('BLY_INVALID');
    expect(parsePayments([{ method: 'pix', amountCents: 500 }])).toEqual([{ method: 'pix', amountCents: 500 }]);
  });
});

describe('caixa', () => {
  it('esperado na gaveta = abertura + movimentos em dinheiro', () => {
    const s = cashSummary(10000, [
      { method: 'cash', amountCents: 8000 }, { method: 'pix', amountCents: 25000 },
      { method: 'cash', amountCents: -3000 }, { method: 'cash', amountCents: 2000 },
    ]);
    expect(s.expectedCashCents).toBe(17000);
    expect(s.byMethod).toEqual({ cash: 7000, pix: 25000 });
  });
});
