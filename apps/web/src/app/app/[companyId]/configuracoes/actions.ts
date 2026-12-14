'use server';
import { revalidatePath } from 'next/cache';
import { requireUser } from '@/lib/supabase/server';
import { friendlyError, type ActionState } from '@/lib/errors';
import { SPECIALTIES } from '@/lib/catalog';
import { isValidDocument, isValidEmail, isValidPhone, isValidSlug, onlyDigits, slugify } from '@/lib/validation';

const ALLOWED = new Set<string>(SPECIALTIES.map((s) => s.value));
const s = (fd: FormData, k: string) => String(fd.get(k) ?? '').trim();

export async function saveCompany(_: ActionState, fd: FormData): Promise<ActionState> {
  const companyId = s(fd, 'company_id');
  if (!/^[0-9a-f-]{36}$/i.test(companyId)) return { ok: false, message: 'Requisição inválida.' };
  const values = {
    trade_name: s(fd, 'trade_name'),
    legal_name: s(fd, 'legal_name') || null,
    slug: slugify(s(fd, 'slug')),
    document: onlyDigits(s(fd, 'document')) || null,
    email: s(fd, 'email').toLowerCase() || null,
    phone: onlyDigits(s(fd, 'phone')) || null,
    specialties: fd.getAll('specialties').map(String).filter((v) => ALLOWED.has(v)),
  };
  const fe: Record<string, string> = {};
  if (values.trade_name.length < 2) fe.trade_name = 'Informe o nome do negócio.';
  if (!isValidSlug(values.slug)) fe.slug = 'Use de 3 a 48 letras minúsculas, números e hífens.';
  if (!isValidDocument(values.document ?? '')) fe.document = 'CPF ou CNPJ inválido.';
  if (values.email && !isValidEmail(values.email)) fe.email = 'E-mail inválido.';
  if (!isValidPhone(values.phone ?? '')) fe.phone = 'Telefone inválido.';
  if (!values.specialties.length) fe.specialties = 'Selecione ao menos uma especialidade.';
  if (Object.keys(fe).length) return { ok: false, message: 'Revise os campos destacados.', fieldErrors: fe };

  const { supabase } = await requireUser();
  const { data, error } = await supabase.from('companies').update(values).eq('id', companyId).select('id');
  if (error || !data?.length) {
    const msg = error?.code === '23505' ? 'Este endereço de agendamento já está em uso.' : friendlyError(error ?? { code: '42501' }, 'Não foi possível salvar.');
    return { ok: false, message: msg, fieldErrors: error?.code === '23505' ? { slug: msg } : undefined };
  }
  revalidatePath(`/app/${companyId}`, 'layout');
  return { ok: true, message: 'Dados da empresa salvos.' };
}
