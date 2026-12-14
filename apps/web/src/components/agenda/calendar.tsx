'use client';
import { useEffect, useState } from 'react';
import { WEEKDAYS_SHORT, formatDateBR, hhmm, toMin, todayISO, weekdayISO, type Appointment, type Professional, type TimeOff, type WeekHours } from '@/lib/agenda';

export const SLOT_MIN = 30;
const SLOT_PX = 44;
const PX_PER_MIN = SLOT_PX / SLOT_MIN;
const TZ = 'America/Sao_Paulo';

type Range = [number, number];

/** Períodos de trabalho no dia (mesma regra do servidor: profissional ∩ funcionamento). */
export function workRanges(date: string, business: WeekHours, pro?: WeekHours): Range[] {
  const d = String(weekdayISO(date)) as keyof WeekHours;
  const toR = (l?: Array<{ start: string; end: string }>) => (l ?? []).map((r) => [toMin(r.start), toMin(r.end)] as Range);
  const hasB = Object.keys(business ?? {}).length > 0;
  const hasP = Object.keys(pro ?? {}).length > 0;
  if (hasB && hasP) {
    const out: Range[] = [];
    for (const [a, b] of toR(business[d])) for (const [c, e] of toR(pro![d])) if (Math.max(a, c) < Math.min(b, e)) out.push([Math.max(a, c), Math.min(b, e)]);
    return out;
  }
  return hasP ? toR(pro![d]) : toR(business[d]);
}

/** Faixa visível do dia: do primeiro início ao último fim (mín. 08–20). */
export function visibleHours(ranges: Range[], appts: Appointment[]): Range {
  let s = 8 * 60;
  let e = 20 * 60;
  for (const [a, b] of ranges) { s = Math.min(s, a); e = Math.max(e, b); }
  for (const a of appts) { s = Math.min(s, a.startMin); e = Math.max(e, a.endMin); }
  return [Math.floor(s / 60) * 60, Math.min(24 * 60, Math.ceil(e / 60) * 60)];
}

const localMin = (ms: number) => {
  const p = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(ms));
  return Number(p.find((x) => x.type === 'hour')!.value) * 60 + Number(p.find((x) => x.type === 'minute')!.value);
};
const localDate = (ms: number) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));

/** Recorte de um bloqueio/folga no dia, em minutos locais. */
export function offInDay(o: TimeOff, date: string): Range | null {
  const s = o.startAt.toMillis();
  const e = o.endAt.toMillis();
  const sd = localDate(s);
  const ed = localDate(e - 1);
  if (date < sd || date > ed) return null;
  return [sd === date ? localMin(s) : 0, ed === date ? (localMin(e) || 24 * 60) : 24 * 60];
}

function useNowMin() {
  const [now, setNow] = useState<{ date: string; min: number } | null>(null);
  useEffect(() => {
    const tick = () => setNow({ date: todayISO(), min: localMin(Date.now()) });
    tick();
    const t = setInterval(tick, 60_000);
    return () => clearInterval(t);
  }, []);
  return now;
}

export type Column = { key: string; title: string; date: string; pro: Professional };

/** Grade de horários com uma coluna por profissional (dia) ou por dia (semana). */
export function TimeGrid({ columns, appts, offs, business, onSlot, onOpen, canBook }: {
  columns: Column[]; appts: Appointment[]; offs: TimeOff[]; business: WeekHours;
  onSlot: (c: Column, min: number) => void; onOpen: (a: Appointment) => void; canBook: (c: Column) => boolean;
}) {
  const now = useNowMin();
  const allRanges = columns.flatMap((c) => workRanges(c.date, business, c.pro.workingHours));
  const [start, end] = visibleHours(allRanges, appts);
  const lines = Array.from({ length: (end - start) / SLOT_MIN }, (_, i) => start + i * SLOT_MIN);
  const height = (end - start) * PX_PER_MIN;

  return (
    <div className="bl-cal" style={{ gridTemplateColumns: `56px repeat(${columns.length}, minmax(150px, 1fr))`, ['--slot-h' as string]: `${SLOT_PX}px` }}>
      <div className="bl-cal-corner" />
      {columns.map((c) => (
        <div key={c.key} className="bl-cal-head" style={{ borderTop: `3px solid ${c.pro.color || 'var(--bl-brand-magenta)'}` }}>{c.title}</div>
      ))}
      <div className="bl-cal-hours">
        {lines.map((m) => <div key={m} className="bl-cal-hour">{m % 60 === 0 ? hhmm(m) : ''}</div>)}
      </div>
      {columns.map((c) => {
        const work = workRanges(c.date, business, c.pro.workingHours);
        // áreas fora do expediente
        const closed: Range[] = [];
        let cur = start;
        for (const [a, b] of [...work].sort((x, y) => x[0] - y[0])) { if (a > cur) closed.push([cur, Math.min(a, end)]); cur = Math.max(cur, b); }
        if (cur < end) closed.push([cur, end]);
        const colAppts = appts.filter((a) => a.date === c.date && a.professionalUid === c.pro.uid && a.status !== 'cancelled');
        const colOffs = offs.filter((o) => o.professionalUid === c.pro.uid).map((o) => ({ o, r: offInDay(o, c.date) })).filter((x) => x.r) as Array<{ o: TimeOff; r: Range }>;
        const bookable = canBook(c);
        return (
          <div key={c.key} className="bl-cal-col" style={{ height }}>
            {closed.map(([a, b]) => <div key={`c${a}`} className="bl-cal-off" style={{ top: (a - start) * PX_PER_MIN, height: (b - a) * PX_PER_MIN }} />)}
            {lines.map((m) => (
              <div key={m} className="bl-cal-line" role={bookable ? 'button' : undefined} tabIndex={bookable ? -1 : undefined}
                aria-label={bookable ? `Agendar ${c.pro.displayName} ${formatDateBR(c.date)} ${hhmm(m)}` : undefined}
                style={{ cursor: bookable ? 'copy' : 'default' }} onClick={() => bookable && onSlot(c, m)} />
            ))}
            {colOffs.map(({ o, r }) => (
              <div key={o.id} className="bl-cal-block" style={{ top: (Math.max(r[0], start) - start) * PX_PER_MIN, height: (Math.min(r[1], end) - Math.max(r[0], start)) * PX_PER_MIN }}>
                {o.kind === 'vacation' ? 'Férias' : o.kind === 'day_off' ? 'Folga' : 'Bloqueado'}{o.reason ? ` · ${o.reason}` : ''}
              </div>
            ))}
            {colAppts.map((a) => (
              <button key={a.id} type="button" className={`bl-appt bl-appt--${a.status}`} onClick={() => onOpen(a)}
                style={{ top: (a.startMin - start) * PX_PER_MIN + 1, height: Math.max(a.durationMin * PX_PER_MIN - 2, 22), ['--pro' as string]: c.pro.color }}
                aria-label={`${hhmm(a.startMin)} ${a.clientName}, ${a.services.map((s) => s.name).join(' e ')}`}>
                <strong>{hhmm(a.startMin)} · {a.clientName}</strong>
                <span>{a.services.map((s) => s.name).join(' + ')}</span>
              </button>
            ))}
            {now && now.date === c.date && now.min >= start && now.min <= end && <div className="bl-now" style={{ top: (now.min - start) * PX_PER_MIN }} aria-hidden />}
          </div>
        );
      })}
    </div>
  );
}

/** Calendário do mês com a quantidade de atendimentos por dia. */
export function MonthGrid({ month, counts, onPick }: { month: string; counts: Map<string, number>; onPick: (date: string) => void }) {
  const first = `${month}-01`;
  const startCell = new Date(Date.parse(`${first}T12:00:00Z`) - weekdayISO(first) * 86_400_000).toISOString().slice(0, 10);
  const today = todayISO();
  const cells = Array.from({ length: 42 }, (_, i) => new Date(Date.parse(`${startCell}T12:00:00Z`) + i * 86_400_000).toISOString().slice(0, 10));
  return (
    <div className="bl-month">
      {WEEKDAYS_SHORT.map((w) => <div key={w} className="bl-month-wd">{w}</div>)}
      {cells.map((d) => {
        const n = counts.get(d) ?? 0;
        return (
          <div key={d} className={`${d.slice(0, 7) !== month ? 'bl-month-out' : ''} ${d === today ? 'bl-month-today' : ''}`}>
            <button type="button" onClick={() => onPick(d)} aria-label={`${formatDateBR(d)}: ${n} atendimento(s)`}>
              <span className="bl-month-num">{Number(d.slice(8))}</span>
              {n > 0 && <div style={{ marginTop: 6 }}><span className="bl-badge bl-badge--brand">{n} {n === 1 ? 'atendimento' : 'atendimentos'}</span></div>}
            </button>
          </div>
        );
      })}
    </div>
  );
}
