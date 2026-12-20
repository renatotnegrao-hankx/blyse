/** Tipos e utilitários do financeiro (Fase 3) no painel web. Valores sempre em centavos. */
import type { Timestamp } from 'firebase/firestore';

export const METHODS = ['cash', 'pix', 'debit', 'credit', 'transfer', 'other'] as const;
export type Method = (typeof METHODS)[number];
export const METHOD_LABEL: Record<string, string> = {
  cash: 'Dinheiro', pix: 'Pix', debit: 'Cartão de débito', credit: 'Cartão de crédito', transfer: 'Transferência', other: 'Outro', multiple: 'Vários',
};

export const INCOME_CATEGORIES: Record<string, string> = { servicos: 'Serviços', produtos: 'Produtos', pacotes: 'Pacotes', outros: 'Outras receitas' };
export const EXPENSE_CATEGORIES: Record<string, string> = {
  aluguel: 'Aluguel', salarios: 'Salários e pró-labore', comissoes: 'Comissões', produtos: 'Produtos e insumos', fornecedores: 'Fornecedores',
  energia_agua: 'Energia e água', internet_telefone: 'Internet e telefone', impostos: 'Impostos e taxas', marketing: 'Marketing',
  manutencao: 'Manutenção', taxas_cartao: 'Taxas de cartão', outros: 'Outras despesas',
};
export const categoryLabel = (kind: string, cat: string) => (kind === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES)[cat] ?? cat;

export type Payment = { method: Method; amountCents: number };
export type SaleItem = { serviceId: string; name: string; priceCents: number; discountCents: number; netCents: number; commissionPct: number; commissionCents: number };
export type Sale = {
  id: string; appointmentId: string | null; clientId: string; clientName: string; professionalUid: string; professionalName: string;
  date: string; items: SaleItem[]; subtotalCents: number; discountCents: number; totalCents: number; payments: Payment[];
  status: 'paid' | 'refunded'; createdAt: Timestamp | null; createdByName: string; refundReason: string | null;
};
export type CashSession = {
  id: string; status: 'open' | 'closed'; date: string; openingCents: number; openedAt: Timestamp | null; openedByName: string;
  closedAt: Timestamp | null; closedByName: string | null; countedCents: number | null; expectedCashCents: number | null;
  differenceCents: number | null; totals: Record<string, number> | null; notes: string; closingNotes?: string;
};
export type CashMovement = {
  id: string; sessionId: string; kind: 'sale' | 'refund' | 'withdrawal' | 'deposit' | 'bill'; method: Method; amountCents: number;
  description: string; createdAt: Timestamp | null; createdByName: string;
};
export const MOVEMENT_LABEL: Record<string, string> = { sale: 'Recebimento', refund: 'Estorno', withdrawal: 'Sangria', deposit: 'Suprimento', bill: 'Conta' };
export type FinanceEntry = {
  id: string; kind: 'income' | 'expense'; category: string; source: 'sale' | 'manual' | 'commission'; description: string; counterpart: string;
  amountCents: number; dueDate: string; competenceDate: string; status: 'pending' | 'paid' | 'cancelled'; paidDate: string | null;
  method: string | null; notes: string; cancelReason: string | null; saleId: string | null; payoutId: string | null;
};
export type Commission = {
  id: string; professionalUid: string; professionalName: string; saleId: string; serviceName: string; clientName: string; date: string;
  baseCents: number; pct: number; amountCents: number; status: 'open' | 'closed' | 'cancelled'; payoutId: string | null; kind: 'sale' | 'reversal';
};
export type Payout = {
  id: string; professionalUid: string; professionalName: string; from: string; to: string; totalCents: number; count: number;
  status: 'pending' | 'paid' | 'cancelled'; transactionId: string; createdAt: Timestamp | null; paidDate: string | null;
};

export const sum = <T,>(rows: T[], f: (r: T) => number) => rows.reduce((a, r) => a + f(r), 0);
export function groupSum<T>(rows: T[], key: (r: T) => string, value: (r: T) => number) {
  const m = new Map<string, number>();
  for (const r of rows) m.set(key(r), (m.get(key(r)) ?? 0) + value(r));
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
}
export const firstOfMonth = (d: string) => `${d.slice(0, 7)}-01`;
export function lastOfMonth(d: string) {
  const [y, m] = d.split('-').map(Number);
  return new Date(Date.UTC(y!, m!, 0)).toISOString().slice(0, 10);
}
export const pct = (part: number, total: number) => (total ? `${Math.round((part / total) * 1000) / 10}%`.replace('.', ',') : '–');

/** CSV com ; (padrão do Excel em pt-BR), valores com vírgula e proteção contra fórmulas. */
export function toCSV(headers: string[], rows: (string | number)[][]) {
  const cell = (v: string | number) => {
    let s = typeof v === 'number' ? (v / 100).toFixed(2).replace('.', ',') : v;
    if (/^[=+\-@]/.test(s) && typeof v === 'string') s = `'${s}`;
    return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [headers, ...rows].map((r) => r.map(cell).join(';')).join('\r\n');
}
export function downloadCSV(name: string, csv: string) {
  const url = URL.createObjectURL(new Blob([`﻿${csv}`], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
