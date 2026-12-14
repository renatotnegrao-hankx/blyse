/**
 * Datas, fuso horário e cálculo de disponibilidade — funções puras (testadas em time.test.ts).
 * Convenções: datas locais "AAAA-MM-DD"; horários em minutos desde a meia-noite local;
 * instantes absolutos em milissegundos UTC.
 */
import { BlyError } from './domain';

export const DEFAULT_TZ = 'America/Sao_Paulo';
export const GRID_MIN = 5; // agendamentos começam em múltiplos de 5 minutos
export const DAY_MS = 86_400_000;

export type Interval = { start: number; end: number }; // ms UTC, fim exclusivo
export type DayKey = '0' | '1' | '2' | '3' | '4' | '5' | '6'; // 0 = domingo
export type TimeRange = { start: string; end: string }; // "HH:MM"
export type WeekHours = Partial<Record<DayKey, TimeRange[]>>;

// ------------------------------------------------------------------ fuso
const dtfCache = new Map<string, Intl.DateTimeFormat>();
function dtf(tz: string) {
  let f = dtfCache.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
    });
    dtfCache.set(tz, f);
  }
  return f;
}

/** Diferença (min) entre o horário local do fuso e UTC naquele instante. */
export function tzOffsetMin(tz: string, utcMs: number): number {
  const parts = Object.fromEntries(dtf(tz).formatToParts(new Date(utcMs)).map((p) => [p.type, p.value]));
  const asUtc = Date.UTC(+parts.year!, +parts.month! - 1, +parts.day!, +parts.hour!, +parts.minute!, +parts.second!);
  return Math.round((asUtc - Math.floor(utcMs / 1000) * 1000) / 60_000);
}

export const isDateStr = (d: unknown): d is string => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`));

/** Instante UTC de "data + minutos" no fuso informado. */
export function localToUtc(date: string, minutes: number, tz = DEFAULT_TZ): number {
  if (!isDateStr(date)) throw new BlyError('BLY_INVALID', 'Data inválida.');
  const naive = Date.parse(`${date}T00:00:00Z`) + minutes * 60_000;
  let off = tzOffsetMin(tz, naive);
  off = tzOffsetMin(tz, naive - off * 60_000); // segunda passada para transições de horário de verão
  return naive - off * 60_000;
}

/** Data local, minutos e dia da semana de um instante UTC. */
export function utcToLocal(ms: number, tz = DEFAULT_TZ): { date: string; minutes: number; weekday: number } {
  const local = ms + tzOffsetMin(tz, ms) * 60_000;
  const d = new Date(local);
  const date = d.toISOString().slice(0, 10);
  return { date, minutes: d.getUTCHours() * 60 + d.getUTCMinutes(), weekday: d.getUTCDay() };
}

export function weekdayOf(date: string): DayKey {
  return String(new Date(`${date}T12:00:00Z`).getUTCDay()) as DayKey;
}

export function addDays(date: string, n: number): string {
  return new Date(Date.parse(`${date}T12:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
}

export function addMonths(date: string, n: number): string | null {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const t = new Date(Date.UTC(y, m - 1 + n, d, 12));
  if (t.getUTCDate() !== d) return null; // ex.: 31/01 + 1 mês não existe
  return t.toISOString().slice(0, 10);
}

/** Dia local inteiro como intervalo UTC. */
export function dayRange(date: string, tz = DEFAULT_TZ): Interval {
  return { start: localToUtc(date, 0, tz), end: localToUtc(addDays(date, 1), 0, tz) };
}

// ------------------------------------------------------------------ horários
export const toMin = (hhmm: string) => {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hhmm);
  if (!m) throw new BlyError('BLY_INVALID', `Horário inválido: ${hhmm}`);
  return Number(m[1]) * 60 + Number(m[2]);
};
export const fmtMin = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

/** Valida e normaliza uma grade semanal (intervalos ordenados, sem sobreposição). */
export function parseWeekHours(raw: unknown): WeekHours {
  if (raw == null) return {};
  if (typeof raw !== 'object') throw new BlyError('BLY_INVALID', 'Horários inválidos.');
  const out: WeekHours = {};
  for (const day of ['0', '1', '2', '3', '4', '5', '6'] as DayKey[]) {
    const list = (raw as Record<string, unknown>)[day];
    if (list == null) continue;
    if (!Array.isArray(list) || list.length > 6) throw new BlyError('BLY_INVALID', 'Horários inválidos.');
    const ranges = list.map((r) => {
      const { start, end } = (r ?? {}) as { start?: unknown; end?: unknown };
      if (typeof start !== 'string' || typeof end !== 'string' || toMin(start) >= toMin(end)) {
        throw new BlyError('BLY_INVALID', 'Cada período precisa ter início antes do fim.');
      }
      return { start, end };
    }).sort((a, b) => toMin(a.start) - toMin(b.start));
    for (let i = 1; i < ranges.length; i++) {
      if (toMin(ranges[i]!.start) < toMin(ranges[i - 1]!.end)) throw new BlyError('BLY_INVALID', 'Há períodos sobrepostos no mesmo dia.');
    }
    if (ranges.length) out[day] = ranges;
  }
  return out;
}

function minutesOf(ranges: TimeRange[] | undefined): Array<[number, number]> {
  return (ranges ?? []).map((r) => [toMin(r.start), toMin(r.end)]);
}

function intersect(a: Array<[number, number]>, b: Array<[number, number]>): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (const [s1, e1] of a) for (const [s2, e2] of b) {
    const s = Math.max(s1, s2);
    const e = Math.min(e1, e2);
    if (s < e) out.push([s, e]);
  }
  return out.sort((x, y) => x[0] - y[0]);
}

/**
 * Períodos de trabalho do dia (UTC): horário do profissional ∩ funcionamento da empresa.
 * Sem grade definida em um dos lados, vale só a outra. Sem nenhuma, o dia é fechado.
 */
export function workIntervals(date: string, business: WeekHours, professional: WeekHours | null | undefined, tz = DEFAULT_TZ): Interval[] {
  const day = weekdayOf(date);
  const hasBusiness = Object.keys(business).length > 0;
  const hasPro = professional != null && Object.keys(professional).length > 0;
  let mins: Array<[number, number]>;
  if (hasBusiness && hasPro) mins = intersect(minutesOf(business[day]), minutesOf(professional![day]));
  else if (hasPro) mins = minutesOf(professional![day]);
  else if (hasBusiness) mins = minutesOf(business[day]);
  else mins = [];
  return mins.map(([s, e]) => ({ start: localToUtc(date, s, tz), end: localToUtc(date, e, tz) }));
}

export const overlaps = (a: Interval, b: Interval) => a.start < b.end && b.start < a.end;
export const within = (inner: Interval, outers: Interval[]) => outers.some((o) => inner.start >= o.start && inner.end <= o.end);

/**
 * Horários livres (início, em ms UTC) para um atendimento de `durationMin` que
 * bloqueia a agenda por `blockMin` (duração + intervalo entre procedimentos).
 */
export function freeSlots(p: { work: Interval[]; busy: Interval[]; durationMin: number; blockMin: number; stepMin: number; notBefore: number }): number[] {
  const out: number[] = [];
  const step = Math.max(GRID_MIN, p.stepMin) * 60_000;
  for (const w of p.work) {
    // alinha ao passo a partir do início do período
    for (let t = w.start; t + p.durationMin * 60_000 <= w.end; t += step) {
      if (t < p.notBefore) continue;
      const block: Interval = { start: t, end: t + p.blockMin * 60_000 };
      const service: Interval = { start: t, end: t + p.durationMin * 60_000 };
      if (!within(service, [w])) continue;
      if (p.busy.some((b) => overlaps(block, b))) continue;
      out.push(t);
    }
  }
  return out;
}
