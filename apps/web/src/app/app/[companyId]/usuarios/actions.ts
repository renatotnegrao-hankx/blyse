'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/supabase/server';
import { friendlyError, type ActionState } from '@/lib/errors';
import { isValidEmail } from '@/lib/validation';
import { siteUrl } from '@/lib/env';

const s = (fd: FormData, k: string) => String(fd.get(k) ?? '').trim();
const ROLES = new Set(['manager', 'receptionist', 'professional', 'finance', 'owner']);
const STATUSES = new Set(['active', 'suspended', 'removed']);
const uuid = (v: string) => /^[0-9a-f-]{36}$/i.test(v);

export type InviteState = ActionState & { link?: string };

export async function inviteMember(_: InviteState, fd: FormData): Promise<InviteState> {
  const companyId = s(fd, 'company_id');
  const email = s(fd, 'email').toLowerCase();
  const role = s(fd, 'role');
  if (!uuid(companyId)) return { ok: false, message: 'Requisição inválida.' };
  if (!isValidEmail(email)) return { ok: false, message: 'Informe um e-mail válido.', fieldErrors: { email: 'E-mail inválido.' } };
  if (!ROLES.has(role) || role === 'owner') return { ok: false, message: 'Perfil inválido.' };

  const { supabase } = await requireUser();
  const { data, error } = await supabase.rpc('create_invitation', {
    p_company: companyId,
    p_email: email,
    p_role: role,
    p_is_professional: role === 'professional' || fd.get('is_professional') === 'on',
  });
  if (error || !data) return { ok: false, message: friendlyError(error, 'Não foi possível criar o convite.') };
  revalidatePath(`/app/${companyId}/usuarios`);
  return {
    ok: true,
    message: `Convite criado para ${email}. Copie o link abaixo e envie pelo WhatsApp ou e-mail — por segurança ele não será exibido de novo.`,
    link: `${siteUrl()}/convite/${data as string}`,
  };
}

export async function revokeInvite(fd: FormData) {
  const companyId = s(fd, 'company_id');
  const id = s(fd, 'invitation_id');
  if (!uuid(companyId) || !uuid(id)) return;
  const { supabase } = await requireUser();
  const { error } = await supabase.rpc('revoke_invitation', { p_invitation: id });
  revalidatePath(`/app/${companyId}/usuarios`);
  redirect(`/app/${companyId}/usuarios?${error ? `erro=${encodeURIComponent(friendlyError(error))}` : 'salvo=1'}`);
}

export async function updateMember(fd: FormData) {
  const companyId = s(fd, 'company_id');
  const membershipId = s(fd, 'membership_id');
  const role = s(fd, 'role');
  const status = s(fd, 'status');
  const back = s(fd, 'back') === 'detail' ? `/app/${companyId}/usuarios/${membershipId}` : `/app/${companyId}/usuarios`;
  if (!uuid(companyId) || !uuid(membershipId)) return;
  if ((role && !ROLES.has(role)) || (status && !STATUSES.has(status))) redirect(`${back}?erro=${encodeURIComponent('Valor inválido.')}`);

  const isProf = fd.get('is_professional_present') ? fd.get('is_professional') === 'on' : null;
  const { supabase } = await requireUser();
  const { error } = await supabase.rpc('update_member', {
    p_membership: membershipId,
    p_role: role || null,
    p_is_professional: isProf,
    p_status: status || null,
    p_display_name: fd.has('display_name') ? s(fd, 'display_name') : null,
  });
  revalidatePath(`/app/${companyId}/usuarios`, 'layout');
  redirect(`${back}?${error ? `erro=${encodeURIComponent(friendlyError(error))}` : 'salvo=1'}`);
}

export async function setPermission(fd: FormData) {
  const companyId = s(fd, 'company_id');
  const membershipId = s(fd, 'membership_id');
  const key = s(fd, 'permission');
  const value = s(fd, 'value'); // 'grant' | 'deny' | 'default'
  if (!uuid(companyId) || !uuid(membershipId) || !/^[a-z_]+\.[a-z_]+$/.test(key)) return;
  const granted = value === 'grant' ? true : value === 'deny' ? false : null;
  const { supabase } = await requireUser();
  const { error } = await supabase.rpc('set_member_permission', { p_membership: membershipId, p_permission: key, p_granted: granted });
  revalidatePath(`/app/${companyId}/usuarios/${membershipId}`);
  redirect(`/app/${companyId}/usuarios/${membershipId}?${error ? `erro=${encodeURIComponent(friendlyError(error))}` : 'salvo=1'}#permissoes`);
}
