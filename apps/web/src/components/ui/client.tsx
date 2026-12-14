'use client';
import { useEffect, useRef, type ReactNode } from 'react';
import { useFormStatus } from 'react-dom';
import { Button } from './index';

/** Botão de envio que mostra carregamento enquanto a Server Action roda. */
export function SubmitButton({ children, variant = 'primary', block, size }: { children: ReactNode; variant?: 'primary' | 'secondary' | 'danger' | 'ghost'; block?: boolean; size?: 'md' | 'sm' }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant={variant} block={block} size={size} loading={pending}>
      {children}
    </Button>
  );
}

/**
 * Confirmação de operação crítica com <dialog> nativo (foco preso e Esc).
 * O formulário só é enviado após a confirmação.
 */
export function ConfirmButton({
  label,
  title,
  description,
  confirmLabel = 'Confirmar',
  action,
  hidden,
  variant = 'danger',
}: {
  label: string;
  title: string;
  description: string;
  confirmLabel?: string;
  action: (formData: FormData) => void | Promise<void>;
  hidden: Record<string, string>;
  variant?: 'danger' | 'secondary' | 'ghost';
}) {
  const ref = useRef<HTMLDialogElement>(null);
  return (
    <>
      <Button type="button" variant={variant === 'danger' ? 'ghost' : variant} size="sm" onClick={() => ref.current?.showModal()}>
        {label}
      </Button>
      <dialog ref={ref} className="bl-dialog" aria-labelledby={`dlg-${label}`}>
        <form action={action} className="bl-dialog-body" onSubmit={() => ref.current?.close()}>
          {Object.entries(hidden).map(([k, v]) => (
            <input key={k} type="hidden" name={k} value={v} />
          ))}
          <h2 id={`dlg-${label}`} className="bl-h2">{title}</h2>
          <p className="bl-muted" style={{ margin: 0 }}>{description}</p>
          <div className="bl-row" style={{ justifyContent: 'flex-end' }}>
            <Button type="button" variant="ghost" onClick={() => ref.current?.close()}>Cancelar</Button>
            <SubmitButton variant={variant === 'danger' ? 'danger' : 'primary'}>{confirmLabel}</SubmitButton>
          </div>
        </form>
      </dialog>
    </>
  );
}

/** Copia um texto (ex.: link de convite) com feedback acessível. */
export function CopyField({ value, label }: { value: string; label: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  return (
    <div className="bl-field">
      <span className="bl-label">{label}</span>
      <div className="bl-row" style={{ flexWrap: 'nowrap' }}>
        <input className="bl-input" readOnly value={value} aria-label={label} onFocus={(e) => e.currentTarget.select()} />
        <Button
          type="button"
          variant="secondary"
          onClick={async () => {
            await navigator.clipboard.writeText(value);
            if (ref.current) ref.current.textContent = 'Link copiado.';
          }}
        >
          Copiar
        </Button>
      </div>
      <span ref={ref} className="bl-hint" aria-live="polite" />
    </div>
  );
}

/** Janela modal acessível (<dialog> nativo: foco preso, Esc fecha). */
export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} className={`bl-dialog${wide ? ' bl-dialog--wide' : ''}`} aria-label={title} onClose={onClose} onCancel={(e) => { e.preventDefault(); onClose(); }}>
      {open && (
        <div className="bl-dialog-body">
          <div className="bl-row" style={{ flexWrap: 'nowrap' }}>
            <h2 className="bl-h2" style={{ flex: 1 }}>{title}</h2>
            <Button type="button" variant="ghost" size="sm" onClick={onClose} aria-label="Fechar">✕</Button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}
