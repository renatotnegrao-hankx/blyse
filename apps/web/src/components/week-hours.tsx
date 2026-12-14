'use client';
import { Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui';
import { WEEKDAYS, toMin, type WeekHours } from '@/lib/agenda';

type Day = keyof WeekHours;
const ORDER: Day[] = ['1', '2', '3', '4', '5', '6', '0'];

/** Problema na grade (períodos invertidos ou sobrepostos), ou null. */
export function weekHoursProblem(h: WeekHours): string | null {
  for (const day of ORDER) {
    const list = [...(h[day] ?? [])].sort((a, b) => toMin(a.start) - toMin(b.start));
    for (let i = 0; i < list.length; i++) {
      if (!list[i]!.start || !list[i]!.end || toMin(list[i]!.start) >= toMin(list[i]!.end)) return `${WEEKDAYS[+day]}: o início precisa ser antes do fim.`;
      if (i > 0 && toMin(list[i]!.start) < toMin(list[i - 1]!.end)) return `${WEEKDAYS[+day]}: há períodos sobrepostos.`;
    }
  }
  return null;
}

/** Editor da grade semanal: vários períodos por dia (ex.: manhã e tarde). */
export function WeekHoursEditor({ value, onChange, disabled }: { value: WeekHours; onChange: (v: WeekHours) => void; disabled?: boolean }) {
  const set = (day: Day, list: Array<{ start: string; end: string }>) => {
    const next = { ...value };
    if (list.length) next[day] = list;
    else delete next[day];
    onChange(next);
  };
  return (
    <div>
      {ORDER.map((day) => {
        const list = value[day] ?? [];
        return (
          <div key={day} className="bl-hours-row">
            <label className="bl-check" style={{ marginTop: 8 }}>
              <input type="checkbox" disabled={disabled} checked={list.length > 0} onChange={(e) => set(day, e.target.checked ? [{ start: '09:00', end: '18:00' }] : [])} />
              <strong className="bl-body-sm">{WEEKDAYS[+day]}</strong>
            </label>
            <div className="bl-stack-sm">
              {list.length === 0 && <span className="bl-muted bl-body-sm" style={{ marginTop: 10 }}>Fechado</span>}
              {list.map((r, i) => (
                <div key={i} className="bl-row" style={{ flexWrap: 'nowrap', gap: 8 }}>
                  <input type="time" step={300} className="bl-input" style={{ maxWidth: 130 }} aria-label={`${WEEKDAYS[+day]} início ${i + 1}`} value={r.start} disabled={disabled}
                    onChange={(e) => set(day, list.map((x, j) => (j === i ? { ...x, start: e.target.value } : x)))} />
                  <span className="bl-muted">até</span>
                  <input type="time" step={300} className="bl-input" style={{ maxWidth: 130 }} aria-label={`${WEEKDAYS[+day]} fim ${i + 1}`} value={r.end} disabled={disabled}
                    onChange={(e) => set(day, list.map((x, j) => (j === i ? { ...x, end: e.target.value } : x)))} />
                  {!disabled && (
                    <Button type="button" size="sm" variant="ghost" aria-label="Remover período" onClick={() => set(day, list.filter((_, j) => j !== i))}><Trash2 size={16} /></Button>
                  )}
                </div>
              ))}
              {!disabled && list.length > 0 && list.length < 4 && (
                <Button type="button" size="sm" variant="ghost" icon={<Plus size={16} />} style={{ alignSelf: 'flex-start' }}
                  onClick={() => set(day, [...list, { start: list[list.length - 1]!.end, end: list[list.length - 1]!.end < '18:00' ? '18:00' : '22:00' }])}>
                  Adicionar período (ex.: após o almoço)
                </Button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
