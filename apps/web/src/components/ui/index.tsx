import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from 'react';
import { AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react';

const cx = (...c: Array<string | false | null | undefined>) => c.filter(Boolean).join(' ');

/* ---------------- Logo ---------------- */
export function Logo({ size = 28, light = false }: { size?: number; light?: boolean }) {
  return (
    <span className={cx('bl-logo', light && 'bl-logo--light')} style={{ fontSize: size }} aria-label="Blyse">
      Blyse
    </span>
  );
}

/* ---------------- Botão ---------------- */
type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'md' | 'sm';
  block?: boolean;
  loading?: boolean;
  icon?: ReactNode;
};
export function Button({ variant = 'primary', size = 'md', block, loading, icon, children, className, disabled, ...rest }: ButtonProps) {
  return (
    <button
      className={cx('bl-btn', `bl-btn--${variant}`, size === 'sm' && 'bl-btn--sm', block && 'bl-btn--block', className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? <span className="bl-spinner" aria-hidden /> : icon}
      {children}
    </button>
  );
}

/* ---------------- Campo de texto ---------------- */
type FieldProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  name: string;
  hint?: string;
  error?: string;
  optional?: boolean;
  prefix?: string;
};
export function TextField({ label, name, hint, error, optional, prefix, id, ...rest }: FieldProps) {
  const fid = id ?? `f-${name}`;
  const describedBy = [hint && `${fid}-hint`, error && `${fid}-err`].filter(Boolean).join(' ') || undefined;
  const input = (
    <input id={fid} name={name} className="bl-input" aria-invalid={error ? true : undefined} aria-describedby={describedBy} required={!optional} {...rest} />
  );
  return (
    <div className="bl-field">
      <label className="bl-label" htmlFor={fid}>
        {label} {optional && <span className="bl-optional">(opcional)</span>}
      </label>
      {prefix ? (
        <div className="bl-input-group">
          <span className="bl-addon">{prefix}</span>
          {input}
        </div>
      ) : (
        input
      )}
      {hint && !error && <span id={`${fid}-hint`} className="bl-hint">{hint}</span>}
      {error && <span id={`${fid}-err`} className="bl-error-text" role="alert">{error}</span>}
    </div>
  );
}

type SelectProps = SelectHTMLAttributes<HTMLSelectElement> & {
  label: string;
  name: string;
  options: Array<{ value: string; label: string }>;
  hint?: string;
};
export function SelectField({ label, name, options, hint, id, ...rest }: SelectProps) {
  const fid = id ?? `f-${name}`;
  return (
    <div className="bl-field">
      <label className="bl-label" htmlFor={fid}>{label}</label>
      <select id={fid} name={name} className="bl-select" {...rest}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
      {hint && <span className="bl-hint">{hint}</span>}
    </div>
  );
}

/* ---------------- Card ---------------- */
export function Card({ children, flat, className, title, action }: { children: ReactNode; flat?: boolean; className?: string; title?: string; action?: ReactNode }) {
  return (
    <section className={cx('bl-card', flat && 'bl-card--flat', className)}>
      {(title || action) && (
        <header className="bl-card-header">
          {title && <h2 className="bl-h3">{title}</h2>}
          <span className="bl-spacer" />
          {action}
        </header>
      )}
      {children}
    </section>
  );
}

/* ---------------- Alerta ---------------- */
const ALERT_ICON = { success: CheckCircle2, danger: XCircle, warning: AlertTriangle, info: Info };
export function Alert({ tone = 'info', children }: { tone?: keyof typeof ALERT_ICON; children: ReactNode }) {
  const Icon = ALERT_ICON[tone];
  return (
    <div className={`bl-alert bl-alert--${tone}`} role={tone === 'danger' ? 'alert' : 'status'}>
      <Icon size={18} aria-hidden />
      <div>{children}</div>
    </div>
  );
}

/* ---------------- Badge ---------------- */
export function Badge({ tone = 'neutral', children }: { tone?: 'neutral' | 'brand' | 'success' | 'danger' | 'warning'; children: ReactNode }) {
  return <span className={cx('bl-badge', tone !== 'neutral' && `bl-badge--${tone}`)}>{children}</span>;
}

/* ---------------- Estado vazio ---------------- */
export function EmptyState({ icon, title, description, action }: { icon: ReactNode; title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="bl-empty">
      <div className="bl-empty-icon" aria-hidden>{icon}</div>
      <h3 className="bl-h3">{title}</h3>
      {description && <p className="bl-muted" style={{ margin: 0, maxWidth: 420 }}>{description}</p>}
      {action}
    </div>
  );
}

/* ---------------- Skeleton ---------------- */
export function Skeleton({ height = 16, width = '100%' }: { height?: number; width?: number | string }) {
  return <div className="bl-skeleton" style={{ height, width }} aria-hidden />;
}

/* ---------------- Avatar ---------------- */
export function Avatar({ name }: { name: string }) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase() ?? '').join('') || '?';
  return <span className="bl-avatar" aria-hidden>{initials}</span>;
}

/* ---------------- Mensagem de resultado de formulário ---------------- */
export function FormMessage({ state }: { state: { ok: boolean; message: string | null } }) {
  if (!state.message) return null;
  return <Alert tone={state.ok ? 'success' : 'danger'}>{state.message}</Alert>;
}
