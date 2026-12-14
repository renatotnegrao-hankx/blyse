'use client';
import { useActionState } from 'react';
import { FormMessage, TextField } from '@/components/ui';
import { SubmitButton } from '@/components/ui/client';
import { friendlyError, initialActionState, type ActionState } from '@/lib/errors';
import { call } from '@/lib/firebase';
import { isValidDocument, isValidEmail, isValidPhone, isValidSlug, onlyDigits, slugify } from '@/lib/validation';

export type CompanyValues = {
  id: string; tradeName: string; legalName: string | null; slug: string; document: string | null;
  email: string | null; phone: string | null; specialties: string[];
};

export function CompanyForm({ company, specialties, readOnly }: { company: CompanyValues; specialties: Array<{ value: string; label: string }>; readOnly: boolean }) {
  const [state, action] = useActionState(async (_: ActionState, fd: FormData): Promise<ActionState> => {
    const s = (k: string) => String(fd.get(k) ?? '').trim();
    const values = {
      tradeName: s('trade_name'), legalName: s('legal_name'), slug: slugify(s('slug')), document: onlyDigits(s('document')),
      email: s('email').toLowerCase(), phone: onlyDigits(s('phone')), specialties: fd.getAll('specialties').map(String),
    };
    const fe: Record<string, string> = {};
    if (values.tradeName.length < 2) fe.trade_name = 'Informe o nome do negócio.';
    if (!isValidSlug(values.slug)) fe.slug = 'Use de 3 a 48 letras minúsculas, números e hífens.';
    if (!isValidDocument(values.document)) fe.document = 'CPF ou CNPJ inválido.';
    if (values.email && !isValidEmail(values.email)) fe.email = 'E-mail inválido.';
    if (!isValidPhone(values.phone)) fe.phone = 'Telefone inválido.';
    if (!values.specialties.length) fe.specialties = 'Selecione ao menos uma especialidade.';
    if (Object.keys(fe).length) return { ok: false, message: 'Revise os campos destacados.', fieldErrors: fe };
    try {
      await call('updateCompany', { companyId: company.id, ...values });
      return { ok: true, message: 'Dados da empresa salvos.' };
    } catch (e) {
      const message = friendlyError(e, 'Não foi possível salvar.');
      const isSlug = (e as { details?: { code?: string } }).details?.code === 'BLY_SLUG_TAKEN';
      return { ok: false, message, fieldErrors: isSlug ? { slug: message } : undefined };
    }
  }, initialActionState);
  const fe = state.fieldErrors ?? {};
  const selected = new Set(company.specialties);
  return (
    <form action={action} className="bl-stack" noValidate>
      <fieldset disabled={readOnly} className="bl-stack" style={{ border: 0, padding: 0, margin: 0 }}>
        <div className="bl-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))' }}>
          <TextField label="Nome fantasia" name="trade_name" defaultValue={company.tradeName} error={fe.trade_name} />
          <TextField label="Razão social" name="legal_name" defaultValue={company.legalName ?? ''} optional />
          <TextField label="CPF ou CNPJ" name="document" inputMode="numeric" defaultValue={company.document ?? ''} optional error={fe.document} />
          <TextField label="E-mail" name="email" type="email" defaultValue={company.email ?? ''} optional error={fe.email} />
          <TextField label="WhatsApp" name="phone" type="tel" defaultValue={company.phone ?? ''} optional error={fe.phone} />
          <TextField label="Endereço do agendamento online" name="slug" prefix="blyse.app/" defaultValue={company.slug} error={fe.slug} />
        </div>
        <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className="bl-label" style={{ marginBottom: 8 }}>Especialidades</legend>
          <div className="bl-chips">
            {specialties.map((sp) => (
              <label key={sp.value}>
                <input type="checkbox" name="specialties" value={sp.value} defaultChecked={selected.has(sp.value)} />
                {sp.label}
              </label>
            ))}
          </div>
          {fe.specialties && <span className="bl-error-text" role="alert">{fe.specialties}</span>}
        </fieldset>
      </fieldset>
      <FormMessage state={state} />
      {!readOnly && <div className="bl-row" style={{ justifyContent: 'flex-end' }}><SubmitButton>Salvar</SubmitButton></div>}
    </form>
  );
}
