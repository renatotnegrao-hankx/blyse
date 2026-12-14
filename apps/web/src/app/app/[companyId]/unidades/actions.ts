'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/supabase/server';
import { friendlyError, type ActionState } from '@/lib/errors';
import { isValidPhone, onlyDigits } from '@/lib/validation';

const UF = new Set('AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO'.split(' '));
const s = (fd: FormData, k: string) => String(fd.get(k) ?? '').trim();
const uuid = (v: string) => /^[0-9a-f-]{36}$/i.test(v);

function readUnit(fd: FormData) {
  const zip = onlyDigits(s(fd, 'zip_code'));
  const state = s(fd, 'state').toUpperCase();
  const phone = s(fd, 'phone');
  const values = {
    name: s(fd, 'name'),
    zip_code: zip || null,
    street: s(fd, 'street') || null,
    number: s(fd, 'number') || null,
    complement: s(fd, 'complement') || null,
    district: s(fd, 'district') || null,
    city: s(fd, 'city') || null,
    state: state || null,
    phone: phone ? onlyDigits(phone) : null,
  };
  const fieldErrors: Record<string, string> = {};
  if (values.name.length < 2) fieldErrors.name = 'Informe o nome da unidade.';
  if (zip && zip.length !== 8) fieldErrors.zip_code = 'CEP deve ter 8 dígitos.';
  if (state && !UF.has(state)) fieldErrors.state = 'UF inválida.';
  if (!isValidPhone(phone)) fieldErrors.phone = 'Telefone inválido.';
  return { values, fieldErrors };
}

export async function saveUnit(_: ActionState, fd: FormData): Promise<ActionState> {
  const companyId = s(fd, 'company_id');
  const unitId = s(fd, 'unit_id');
  if (!uuid(companyId) || (unitId && !uuid(unitId))) return { ok: false, message: 'Requisição inválida.' };
  const { values, fieldErrors } = readUnit(fd);
  if (Object.keys(fieldErrors).length) return { ok: false, message: 'Revise os campos destacados.', fieldErrors };

  const { supabase } = await requireUser();
  const query = unitId
    ? supabase.from('units').update(values).eq('id', unitId).eq('company_id', companyId).select('id')
    : supabase.from('units').insert({ ...values, company_id: companyId }).select('id');
  const { data, error } = await query;
  if (error || !data?.length) return { ok: false, message: friendlyError(error ?? { code: '42501' }, 'Não foi possível salvar a unidade.') };

  revalidatePath(`/app/${companyId}/unidades`);
  redirect(`/app/${companyId}/unidades?salvo=1`);
}

export async function toggleUnit(fd: FormData) {
  const companyId = s(fd, 'company_id');
  const unitId = s(fd, 'unit_id');
  const active = s(fd, 'active') === 'true';
  if (!uuid(companyId) || !uuid(unitId)) return;
  const { supabase } = await requireUser();
  const { data, error } = await supabase.from('units').update({ active }).eq('id', unitId).eq('company_id', companyId).eq('is_main', false).select('id');
  revalidatePath(`/app/${companyId}/unidades`);
  if (error || !data?.length) redirect(`/app/${companyId}/unidades?erro=1`);
  redirect(`/app/${companyId}/unidades?salvo=1`);
}
