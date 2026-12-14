'use server';
import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/supabase/server';
import { friendlyError, type ActionState } from '@/lib/errors';
import { SPECIALTIES } from '@/lib/catalog';
import { isValidDocument, isValidPhone, isValidSlug, onlyDigits, slugify } from '@/lib/validation';

const ALLOWED = new Set<string>(SPECIALTIES.map((s) => s.value));

export async function createCompany(_: ActionState, fd: FormData): Promise<ActionState> {
  const kind = fd.get('kind') === 'autonomous' ? 'autonomous' : 'establishment';
  const tradeName = String(fd.get('trade_name') ?? '').trim();
  const slug = slugify(String(fd.get('slug') ?? '') || tradeName);
  const phone = String(fd.get('phone') ?? '').trim();
  const document = String(fd.get('document') ?? '').trim();
  const specialties = fd.getAll('specialties').map(String).filter((s) => ALLOWED.has(s));

  const fieldErrors: Record<string, string> = {};
  if (tradeName.length < 2) fieldErrors.trade_name = 'Informe o nome do negócio.';
  if (!isValidSlug(slug)) fieldErrors.slug = 'Use de 3 a 48 letras minúsculas, números e hífens.';
  if (!isValidPhone(phone)) fieldErrors.phone = 'Telefone inválido. Inclua o DDD.';
  if (!isValidDocument(document)) fieldErrors.document = 'CPF ou CNPJ inválido.';
  if (specialties.length === 0) fieldErrors.specialties = 'Selecione ao menos uma especialidade.';
  if (Object.keys(fieldErrors).length) return { ok: false, message: 'Revise os campos destacados.', fieldErrors };

  const { supabase } = await requireUser();
  const { data, error } = await supabase.rpc('create_company', {
    p_trade_name: tradeName,
    p_slug: slug,
    p_kind: kind,
    p_specialties: specialties,
    p_phone: phone ? onlyDigits(phone) : null,
    p_document: document ? onlyDigits(document) : null,
  });
  if (error || !data) {
    const message = friendlyError(error, 'Não foi possível cadastrar o negócio.');
    return { ok: false, message, fieldErrors: error?.hint === 'BLY_SLUG_TAKEN' ? { slug: message } : undefined };
  }
  redirect(`/app/${data as string}?bemvindo=1`);
}
