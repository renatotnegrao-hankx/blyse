'use client';
import { useActionState } from 'react';
import { addDoc, collection, doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { Button, FormMessage, TextField } from '@/components/ui';
import { SubmitButton } from '@/components/ui/client';
import { friendlyError, initialActionState, type ActionState } from '@/lib/errors';
import { requireFb } from '@/lib/firebase';
import { isValidPhone, onlyDigits } from '@/lib/validation';

const UF = new Set('AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO'.split(' '));

export type UnitValues = {
  id?: string; name?: string; zipCode?: string | null; street?: string | null; number?: string | null;
  complement?: string | null; district?: string | null; city?: string | null; state?: string | null; phone?: string | null;
};

export function UnitForm({ companyId, unit, onDone }: { companyId: string; unit?: UnitValues; onDone: (msg: string) => void }) {
  const [state, action] = useActionState(async (_: ActionState, fd: FormData): Promise<ActionState> => {
    const s = (k: string) => String(fd.get(k) ?? '').trim();
    const zip = onlyDigits(s('zip_code'));
    const uf = s('state').toUpperCase();
    const phone = s('phone');
    const values = {
      name: s('name'),
      zipCode: zip || null,
      street: s('street') || null,
      number: s('number') || null,
      complement: s('complement') || null,
      district: s('district') || null,
      city: s('city') || null,
      state: uf || null,
      phone: onlyDigits(phone) || null,
    };
    const fieldErrors: Record<string, string> = {};
    if (values.name.length < 2) fieldErrors.name = 'Informe o nome da unidade.';
    if (zip && zip.length !== 8) fieldErrors.zip_code = 'CEP deve ter 8 dígitos.';
    if (uf && !UF.has(uf)) fieldErrors.state = 'UF inválida.';
    if (!isValidPhone(phone)) fieldErrors.phone = 'Telefone inválido.';
    if (Object.keys(fieldErrors).length) return { ok: false, message: 'Revise os campos destacados.', fieldErrors };

    const { db, auth } = requireFb();
    const stamp = { updatedAt: serverTimestamp(), updatedBy: auth.currentUser!.uid };
    try {
      if (unit?.id) {
        await updateDoc(doc(db, `companies/${companyId}/units/${unit.id}`), { ...values, ...stamp });
      } else {
        await addDoc(collection(db, `companies/${companyId}/units`), { ...values, isMain: false, active: true, createdAt: serverTimestamp(), ...stamp });
      }
      onDone(unit?.id ? 'Unidade atualizada.' : 'Unidade cadastrada.');
      return { ok: true, message: null };
    } catch (e) {
      return { ok: false, message: friendlyError(e, 'Não foi possível salvar a unidade.') };
    }
  }, initialActionState);
  const fe = state.fieldErrors ?? {};
  const v = unit ?? {};

  return (
    <form action={action} className="bl-stack" noValidate>
      <TextField label="Nome da unidade" name="name" defaultValue={v.name ?? ''} error={fe.name} />
      <div className="bl-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))' }}>
        <TextField label="CEP" name="zip_code" inputMode="numeric" defaultValue={v.zipCode ?? ''} optional error={fe.zip_code} autoComplete="postal-code" />
        <TextField label="Rua" name="street" defaultValue={v.street ?? ''} optional maxLength={160} autoComplete="address-line1" />
        <TextField label="Número" name="number" defaultValue={v.number ?? ''} optional maxLength={20} />
        <TextField label="Complemento" name="complement" defaultValue={v.complement ?? ''} optional maxLength={80} autoComplete="address-line2" />
        <TextField label="Bairro" name="district" defaultValue={v.district ?? ''} optional maxLength={80} />
        <TextField label="Cidade" name="city" defaultValue={v.city ?? ''} optional maxLength={80} autoComplete="address-level2" />
        <TextField label="UF" name="state" maxLength={2} defaultValue={v.state ?? ''} optional error={fe.state} autoComplete="address-level1" />
        <TextField label="Telefone" name="phone" type="tel" defaultValue={v.phone ?? ''} optional error={fe.phone} />
      </div>
      <FormMessage state={state} />
      <div className="bl-row" style={{ justifyContent: 'flex-end' }}>
        <Button type="button" variant="ghost" onClick={() => onDone('')}>Cancelar</Button>
        <SubmitButton>{v.id ? 'Salvar alterações' : 'Cadastrar unidade'}</SubmitButton>
      </div>
    </form>
  );
}
