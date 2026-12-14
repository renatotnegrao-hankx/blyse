'use client';
import Link from 'next/link';
import { useActionState } from 'react';
import { FormMessage, TextField } from '@/components/ui';
import { SubmitButton } from '@/components/ui/client';
import { initialActionState } from '@/lib/errors';
import { saveUnit } from './actions';

export type UnitValues = {
  id?: string; name?: string; zip_code?: string | null; street?: string | null; number?: string | null;
  complement?: string | null; district?: string | null; city?: string | null; state?: string | null; phone?: string | null;
};

export function UnitForm({ companyId, unit, cancelHref }: { companyId: string; unit?: UnitValues; cancelHref: string }) {
  const [state, action] = useActionState(saveUnit, initialActionState);
  const fe = state.fieldErrors ?? {};
  const v = unit ?? {};
  return (
    <form action={action} className="bl-stack" noValidate>
      <input type="hidden" name="company_id" value={companyId} />
      {v.id && <input type="hidden" name="unit_id" value={v.id} />}
      <TextField label="Nome da unidade" name="name" defaultValue={v.name ?? ''} error={fe.name} />
      <div className="bl-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))' }}>
        <TextField label="CEP" name="zip_code" inputMode="numeric" defaultValue={v.zip_code ?? ''} optional error={fe.zip_code} autoComplete="postal-code" />
        <TextField label="Rua" name="street" defaultValue={v.street ?? ''} optional autoComplete="address-line1" />
        <TextField label="Número" name="number" defaultValue={v.number ?? ''} optional />
        <TextField label="Complemento" name="complement" defaultValue={v.complement ?? ''} optional autoComplete="address-line2" />
        <TextField label="Bairro" name="district" defaultValue={v.district ?? ''} optional />
        <TextField label="Cidade" name="city" defaultValue={v.city ?? ''} optional autoComplete="address-level2" />
        <TextField label="UF" name="state" maxLength={2} defaultValue={v.state ?? ''} optional error={fe.state} autoComplete="address-level1" />
        <TextField label="Telefone" name="phone" type="tel" defaultValue={v.phone ?? ''} optional error={fe.phone} />
      </div>
      <FormMessage state={state} />
      <div className="bl-row" style={{ justifyContent: 'flex-end' }}>
        <Link href={cancelHref} className="bl-btn bl-btn--ghost">Cancelar</Link>
        <SubmitButton>{v.id ? 'Salvar alterações' : 'Cadastrar unidade'}</SubmitButton>
      </div>
    </form>
  );
}
