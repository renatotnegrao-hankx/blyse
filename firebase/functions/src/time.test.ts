import { describe, expect, it } from 'vitest';
import { checkTransition, seriesDates, timeOffInterval } from './booking';
import { BlyError } from './domain';
import { addMonths, dayRange, fmtMin, freeSlots, localToUtc, parseWeekHours, tzOffsetMin, utcToLocal, weekdayOf, workIntervals } from './time';

const TZ = 'America/Sao_Paulo';
const H = 3_600_000;
const code = (fn: () => unknown) => {
  try { fn(); return 'OK'; } catch (e) { return e instanceof BlyError ? e.code : String(e); }
};

describe('fuso horário', () => {
  it('São Paulo é UTC-3 (sem horário de verão desde 2019)', () => {
    expect(tzOffsetMin(TZ, Date.UTC(2026, 11, 14, 15))).toBe(-180);
    expect(localToUtc('2026-12-14', 9 * 60, TZ)).toBe(Date.UTC(2026, 11, 14, 12));
  });
  it('ida e volta local ↔ UTC', () => {
    const ms = localToUtc('2026-12-31', 23 * 60 + 30, TZ);
    expect(utcToLocal(ms, TZ)).toEqual({ date: '2026-12-31', minutes: 1410, weekday: 4 });
  });
  it('respeita horário de verão em outros fusos (Nova York)', () => {
    expect(localToUtc('2026-07-01', 9 * 60, 'America/New_York')).toBe(Date.UTC(2026, 6, 1, 13));
    expect(localToUtc('2026-12-01', 9 * 60, 'America/New_York')).toBe(Date.UTC(2026, 11, 1, 14));
  });
  it('dia da semana e meses', () => {
    expect(weekdayOf('2026-12-14')).toBe('1'); // segunda
    expect(addMonths('2026-01-31', 1)).toBeNull();
    expect(addMonths('2026-01-15', 1)).toBe('2026-02-15');
    expect(fmtMin(545)).toBe('09:05');
    expect(dayRange('2026-12-14', TZ).end - dayRange('2026-12-14', TZ).start).toBe(24 * H);
  });
});

describe('grade de horários', () => {
  it('valida e ordena', () => {
    expect(parseWeekHours({ '1': [{ start: '14:00', end: '18:00' }, { start: '09:00', end: '12:00' }] })).toEqual({
      '1': [{ start: '09:00', end: '12:00' }, { start: '14:00', end: '18:00' }],
    });
  });
  it('recusa sobreposição, horário invertido e formato errado', () => {
    expect(code(() => parseWeekHours({ '1': [{ start: '09:00', end: '12:00' }, { start: '11:00', end: '13:00' }] }))).toBe('BLY_INVALID');
    expect(code(() => parseWeekHours({ '1': [{ start: '12:00', end: '09:00' }] }))).toBe('BLY_INVALID');
    expect(code(() => parseWeekHours({ '1': [{ start: '9h', end: '12:00' }] }))).toBe('BLY_INVALID');
  });
  it('profissional ∩ funcionamento', () => {
    const business = { '1': [{ start: '08:00', end: '20:00' }] };
    const pro = { '1': [{ start: '07:00', end: '12:00' }, { start: '13:00', end: '21:00' }] };
    const w = workIntervals('2026-12-14', business, pro, TZ);
    expect(w.map((i) => [utcToLocal(i.start, TZ).minutes, utcToLocal(i.end, TZ).minutes])).toEqual([[480, 720], [780, 1200]]);
  });
  it('sem grade nenhuma = fechado; domingo sem horário = fechado', () => {
    expect(workIntervals('2026-12-14', {}, null, TZ)).toEqual([]);
    expect(workIntervals('2026-12-13', { '1': [{ start: '08:00', end: '18:00' }] }, null, TZ)).toEqual([]);
  });
});

describe('horários livres', () => {
  const day = (h: number, m = 0) => localToUtc('2026-12-14', h * 60 + m, TZ);
  const work = [{ start: day(9), end: day(12) }];
  const slots = (busy: Array<[number, number]>, durationMin = 60, blockMin = 60, notBefore = 0) =>
    freeSlots({ work, busy: busy.map(([s, e]) => ({ start: s, end: e })), durationMin, blockMin, stepMin: 30, notBefore }).map((t) => fmtMin(utcToLocal(t, TZ).minutes));

  it('dia livre: atendimento termina até o fim do expediente', () => {
    expect(slots([])).toEqual(['09:00', '09:30', '10:00', '10:30', '11:00']);
  });
  it('não sobrepõe atendimento existente', () => {
    expect(slots([[day(10), day(11)]])).toEqual(['09:00', '11:00']);
  });
  it('intervalo entre procedimentos bloqueia o horário seguinte', () => {
    // 60 min de serviço + 15 de intervalo: 09:30 bloquearia até 10:45 e colidiria com 10:30
    expect(slots([[day(10, 30), day(11, 30)]], 60, 75)).toEqual(['09:00']);
  });
  it('respeita a antecedência mínima', () => {
    expect(slots([], 60, 60, day(10, 15))).toEqual(['10:30', '11:00']);
  });
});

describe('regras da agenda', () => {
  it('transições de situação', () => {
    expect(code(() => checkTransition('scheduled', 'confirmed'))).toBe('OK');
    expect(code(() => checkTransition('confirmed', 'completed'))).toBe('OK');
    expect(code(() => checkTransition('no_show', 'scheduled'))).toBe('OK');
    expect(code(() => checkTransition('cancelled', 'scheduled'))).toBe('BLY_INVALID_STATUS');
    expect(code(() => checkTransition('completed', 'cancelled'))).toBe('BLY_INVALID_STATUS');
  });
  it('séries recorrentes (máx. 12, pula meses sem o dia)', () => {
    expect(seriesDates('2026-12-14', { freq: 'weekly', count: 3 })).toEqual(['2026-12-14', '2026-12-21', '2026-12-28']);
    expect(seriesDates('2026-12-14', { freq: 'biweekly', count: 2 })).toEqual(['2026-12-14', '2026-12-28']);
    expect(seriesDates('2026-01-31', { freq: 'monthly', count: 3 })).toEqual(['2026-01-31', '2026-03-31', '2026-05-31']);
    expect(seriesDates('2026-12-14', { freq: 'weekly', count: 99 })).toHaveLength(12);
  });
  it('bloqueios, folgas e férias viram intervalos corretos', () => {
    const b = timeOffInterval({ professionalUid: 'p', kind: 'block', startDate: '2026-12-14', startTime: '12:00', endTime: '13:00' }, TZ);
    expect([b.start, b.end]).toEqual([localToUtc('2026-12-14', 720, TZ), localToUtc('2026-12-14', 780, TZ)]);
    const v = timeOffInterval({ professionalUid: 'p', kind: 'vacation', startDate: '2026-12-20', endDate: '2026-12-22' }, TZ);
    expect(v.dates).toEqual(['2026-12-20', '2026-12-21', '2026-12-22']);
    expect(v.end - v.start).toBe(3 * 24 * H);
    expect(code(() => timeOffInterval({ professionalUid: 'p', kind: 'vacation', startDate: '2026-12-20', endDate: '2026-12-01' }, TZ))).toBe('BLY_INVALID');
    expect(code(() => timeOffInterval({ professionalUid: 'p', kind: 'vacation', startDate: '2026-01-01', endDate: '2026-06-01' }, TZ))).toBe('BLY_INVALID');
  });
});
