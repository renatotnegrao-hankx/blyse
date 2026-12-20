/** Tipos e utilitários da agenda, serviços e clientes (painel web). */
import type { Timestamp } from 'firebase/firestore';

export type WeekHours = Partial<Record<'0' | '1' | '2' | '3' | '4' | '5' | '6', Array<{ start: string; end: string }>>>;

export type Service = {
  id: string; name: string; categoryId: string | null; description: string; durationMin: number; bufferMin: number;
  priceCents: number; professionalUids: string[]; commissionPct: number | null; onlineBooking: boolean; active: boolean; order: number;
};
export type Category = { id: string; name: string; order: number; active: boolean };
export type Professional = {
  id: string; uid: string; displayName: string; inAgenda: boolean; active: boolean; acceptsOnline: boolean;
  color: string; specialties: string[]; bio: string; workingHours: WeekHours;
};
export type AppointmentStatus = 'scheduled' | 'confirmed' | 'completed' | 'cancelled' | 'no_show';
export type Appointment = {
  id: string; clientId: string; clientName: string; clientPhone: string | null; professionalUid: string; professionalName: string;
  services: Array<{ id: string; name: string; durationMin: number; priceCents: number }>; serviceIds: string[];
  date: string; startMin: number; endMin: number; startAt: Timestamp; durationMin: number; priceCents: number;
  status: AppointmentStatus; source: 'staff' | 'online'; notes: string; isSqueeze: boolean; seriesId: string | null;
  seriesIndex: number | null; cancelReason?: string | null;
  saleId?: string | null; paymentStatus?: 'paid' | 'refunded' | null; paidCents?: number;
};
export type Client = {
  id: string; name: string; nameLower: string; phone: string | null; email: string | null; birthDate: string | null;
  notes: string; preferences: string; tags: string[]; source: string; active: boolean; professionalUids: string[];
  visitsCount: number; lastVisitAt: Timestamp | null;
};
export type TimeOff = { id: string; professionalUid: string; kind: 'block' | 'day_off' | 'vacation'; startDate: string; endDate: string; startAt: Timestamp; endAt: Timestamp; reason: string };
export type WaitItem = { id: string; clientId: string | null; clientName: string; clientPhone: string | null; serviceId: string | null; professionalUid: string | null; preferredDate: string | null; preferredPeriod: string | null; notes: string; status: 'open' | 'scheduled' | 'cancelled' };

export const STATUS: Record<AppointmentStatus, { label: string; tone: 'brand' | 'success' | 'neutral' | 'danger' | 'warning' }> = {
  scheduled: { label: 'Agendado', tone: 'brand' },
  confirmed: { label: 'Confirmado', tone: 'success' },
  completed: { label: 'Concluído', tone: 'neutral' },
  cancelled: { label: 'Cancelado', tone: 'danger' },
  no_show: { label: 'Faltou', tone: 'warning' },
};
export const TIME_OFF_KIND = { block: 'Bloqueio de horário', day_off: 'Folga', vacation: 'Férias' } as const;
export const WEEKDAYS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
export const WEEKDAYS_SHORT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

// ------------------------------------------------------------------ dinheiro
const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
export const formatBRL = (cents: number) => brl.format((cents ?? 0) / 100);
/** "1.234,56" / "80" / "R$ 80,00" → centavos (inteiro). Null se inválido. */
export function parseBRL(input: string): number | null {
  const clean = input.replace(/[R$\s]/g, '').replace(/\./g, '').replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(clean)) return null;
  return Math.round(Number(clean) * 100);
}

// ------------------------------------------------------------------ datas (strings AAAA-MM-DD, fuso de São Paulo)
export const TZ = 'America/Sao_Paulo';
export function todayISO(tz = TZ): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}
export const addDaysISO = (d: string, n: number) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
export const weekdayISO = (d: string) => new Date(`${d}T12:00:00Z`).getUTCDay();
export const startOfWeekISO = (d: string) => addDaysISO(d, -weekdayISO(d)); // domingo
export const monthOf = (d: string) => d.slice(0, 7);
export function formatDateBR(d: string, opts: Intl.DateTimeFormatOptions = { day: '2-digit', month: '2-digit', year: 'numeric' }) {
  return new Date(`${d}T12:00:00Z`).toLocaleDateString('pt-BR', { timeZone: 'UTC', ...opts });
}
export const hhmm = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
export const toMin = (t: string) => {
  const [h, m] = t.split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
};
export const formatDuration = (min: number) => (min < 60 ? `${min} min` : `${Math.floor(min / 60)}h${min % 60 ? String(min % 60).padStart(2, '0') : ''}`);

export function formatPhone(digits: string | null | undefined) {
  const d = (digits ?? '').replace(/\D/g, '');
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return d;
}
export const whatsappLink = (digits: string | null | undefined) => {
  const d = (digits ?? '').replace(/\D/g, '');
  return d ? `https://wa.me/${d.length <= 11 ? `55${d}` : d}` : null;
};
