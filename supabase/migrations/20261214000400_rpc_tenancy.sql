-- ============================================================================
-- BLYSE — Fase 1 — Funções de negócio (RPC) para empresa, equipe e acesso
-- Toda alteração de vínculo e permissão passa por aqui, com validação no banco.
-- ============================================================================

-- Erro padronizado: o app traduz o código (ex.: BLY_FORBIDDEN) para mensagem
create or replace function private.fail(p_code text, p_message text)
returns void language plpgsql set search_path = '' as $$
begin
  raise exception '%', p_message using errcode = 'P0001', hint = p_code;
end $$;

create or replace function private.require_user()
returns uuid language plpgsql stable set search_path = '' as $$
declare v uuid := auth.uid();
begin
  if v is null then perform private.fail('BLY_UNAUTHENTICATED', 'Sessão expirada. Entre novamente.'); end if;
  return v;
end $$;

create or replace function private.require_permission(p_company uuid, p_key text)
returns void language plpgsql stable set search_path = '' as $$
begin
  perform private.require_user();
  if not private.has_permission(p_company, p_key) then
    perform private.fail('BLY_FORBIDDEN', 'Você não tem permissão para esta ação.');
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Criar empresa (estabelecimento ou profissional autônomo)
-- Cria empresa + unidade principal + vínculo de proprietário numa transação.
-- ---------------------------------------------------------------------------
create or replace function public.create_company(
  p_trade_name  text,
  p_slug        text,
  p_kind        public.company_kind default 'establishment',
  p_specialties text[] default '{}',
  p_phone       text default null,
  p_document    text default null,
  p_unit_name   text default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := private.require_user();
  v_company uuid;
  v_unit uuid;
  v_member uuid;
  v_slug text := lower(trim(p_slug));
begin
  if (select count(*) from public.memberships m
      where m.user_id = v_user and m.role = 'owner' and m.status = 'active') >= 10 then
    perform private.fail('BLY_LIMIT', 'Limite de empresas por conta atingido.');
  end if;
  if exists (select 1 from public.companies c where c.slug = v_slug) then
    perform private.fail('BLY_SLUG_TAKEN', 'Este endereço de agendamento já está em uso.');
  end if;

  insert into public.profiles (id) values (v_user) on conflict (id) do nothing;

  insert into public.companies (slug, kind, trade_name, document, specialties, phone, created_by)
  values (v_slug, p_kind, trim(p_trade_name), nullif(regexp_replace(coalesce(p_document,''), '\D', '', 'g'), ''),
          coalesce(p_specialties, '{}'), nullif(trim(coalesce(p_phone,'')), ''), v_user)
  returning id into v_company;

  insert into public.units (company_id, name, is_main)
  values (v_company, coalesce(nullif(trim(p_unit_name), ''), trim(p_trade_name)), true)
  returning id into v_unit;

  insert into public.memberships (company_id, user_id, role, is_professional, status)
  values (v_company, v_user, 'owner', p_kind = 'autonomous', 'active')
  returning id into v_member;

  return v_company;
end $$;

-- ---------------------------------------------------------------------------
-- Empresas do usuário logado (para a tela "Selecionar empresa")
-- ---------------------------------------------------------------------------
create or replace function public.my_companies()
returns table (
  company_id uuid, trade_name text, slug text, kind public.company_kind,
  logo_path text, role public.member_role, is_professional boolean, membership_id uuid
)
language sql stable security invoker set search_path = '' as $$
  select c.id, c.trade_name, c.slug, c.kind, c.logo_path, m.role, m.is_professional, m.id
  from public.memberships m
  join public.companies c on c.id = m.company_id
  where m.user_id = auth.uid() and m.status = 'active' and c.status <> 'closed'
  order by c.trade_name
$$;

-- Permissões efetivas do usuário logado numa empresa (a UI usa para mostrar/ocultar;
-- o banco continua sendo quem decide)
create or replace function public.my_permissions(p_company uuid)
returns text[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(p.key order by p.key), '{}')
  from public.permissions p
  where private.has_permission(p_company, p.key)
$$;

-- ---------------------------------------------------------------------------
-- Convites
-- Somente o proprietário convida gerente/financeiro; quem tem users.manage
-- convida recepcionista e profissional. Ninguém é convidado como proprietário.
-- ---------------------------------------------------------------------------
create or replace function public.create_invitation(
  p_company uuid, p_email text, p_role public.member_role, p_is_professional boolean default false
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := private.require_user();
  v_token text;
  v_email text := lower(trim(p_email));
begin
  perform private.require_permission(p_company, 'users.manage');
  if p_role = 'owner' then
    perform private.fail('BLY_INVALID_ROLE', 'Não é possível convidar um proprietário.');
  end if;
  if p_role in ('manager', 'finance') and private.member_role(p_company) <> 'owner' then
    perform private.fail('BLY_FORBIDDEN', 'Somente o proprietário pode convidar gerentes e financeiro.');
  end if;
  if exists (select 1 from public.memberships m join auth.users u on u.id = m.user_id
             where m.company_id = p_company and lower(u.email) = v_email and m.status = 'active') then
    perform private.fail('BLY_ALREADY_MEMBER', 'Esta pessoa já faz parte da equipe.');
  end if;

  -- substitui convite aberto anterior para o mesmo e-mail
  update public.invitations set revoked_at = now()
  where company_id = p_company and lower(email) = v_email and accepted_at is null and revoked_at is null;

  v_token := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  insert into public.invitations (company_id, email, role, is_professional, token_hash, invited_by)
  values (p_company, v_email, p_role, coalesce(p_is_professional, p_role = 'professional'),
          encode(sha256(convert_to(v_token, 'UTF8')), 'hex'), v_user);
  return v_token;  -- exibido uma única vez para compartilhar o link
end $$;

create or replace function public.revoke_invitation(p_invitation uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_company uuid;
begin
  select company_id into v_company from public.invitations where id = p_invitation;
  if v_company is null then perform private.fail('BLY_NOT_FOUND', 'Convite não encontrado.'); end if;
  perform private.require_permission(v_company, 'users.manage');
  update public.invitations set revoked_at = now()
  where id = p_invitation and accepted_at is null and revoked_at is null;
end $$;

create or replace function public.accept_invitation(p_token text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := private.require_user();
  v_email text := lower(coalesce(auth.jwt() ->> 'email', (select u.email from auth.users u where u.id = v_user)));
  v_inv public.invitations;
begin
  select * into v_inv from public.invitations
  where token_hash = encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex')
  for update;

  if v_inv.id is null or v_inv.revoked_at is not null then
    perform private.fail('BLY_INVITE_INVALID', 'Convite inválido ou cancelado.');
  elsif v_inv.accepted_at is not null then
    perform private.fail('BLY_INVITE_USED', 'Este convite já foi utilizado.');
  elsif v_inv.expires_at < now() then
    perform private.fail('BLY_INVITE_EXPIRED', 'Este convite expirou. Peça um novo.');
  elsif lower(v_inv.email) <> v_email then
    perform private.fail('BLY_INVITE_EMAIL', 'Este convite foi enviado para outro e-mail.');
  end if;

  insert into public.profiles (id) values (v_user) on conflict (id) do nothing;

  insert into public.memberships (company_id, user_id, role, is_professional, status)
  values (v_inv.company_id, v_user, v_inv.role, v_inv.is_professional, 'active')
  on conflict (company_id, user_id) do update
    set role = excluded.role, is_professional = excluded.is_professional, status = 'active'
    where public.memberships.role <> 'owner';

  update public.invitations set accepted_at = now(), accepted_by = v_user where id = v_inv.id;
  return v_inv.company_id;
end $$;

-- Prévia do convite para a tela de aceite (somente quem tem o token em mãos)
create or replace function public.invitation_preview(p_token text)
returns table (company_name text, role public.member_role, email text, status text)
language sql stable security definer set search_path = '' as $$
  select c.trade_name, i.role, i.email,
         case when i.revoked_at is not null then 'revoked'
              when i.accepted_at is not null then 'used'
              when i.expires_at < now() then 'expired'
              else 'open' end
  from public.invitations i
  join public.companies c on c.id = i.company_id
  where i.token_hash = encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex')
    and auth.uid() is not null
$$;

-- ---------------------------------------------------------------------------
-- Alterar vínculo (perfil, atendimento, status, nome de exibição)
-- ---------------------------------------------------------------------------
create or replace function public.update_member(
  p_membership uuid,
  p_role public.member_role default null,
  p_is_professional boolean default null,
  p_status public.member_status default null,
  p_display_name text default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := private.require_user();
  v_m public.memberships;
  v_caller_role public.member_role;
  v_new_role public.member_role;
  v_new_status public.member_status;
begin
  select * into v_m from public.memberships where id = p_membership for update;
  if v_m.id is null then perform private.fail('BLY_NOT_FOUND', 'Pessoa não encontrada.'); end if;
  perform private.require_permission(v_m.company_id, 'users.manage');
  v_caller_role := private.member_role(v_m.company_id);
  v_new_role := coalesce(p_role, v_m.role);
  v_new_status := coalesce(p_status, v_m.status);

  if v_caller_role <> 'owner' and (v_m.role in ('owner','manager','finance') or v_new_role in ('owner','manager','finance')) then
    perform private.fail('BLY_FORBIDDEN', 'Somente o proprietário pode alterar este perfil.');
  end if;
  if v_m.user_id = v_user and (v_new_role <> v_m.role or v_new_status <> 'active') and v_caller_role <> 'owner' then
    perform private.fail('BLY_SELF_CHANGE', 'Você não pode alterar o próprio perfil de acesso.');
  end if;
  if v_new_status = 'invited' then
    perform private.fail('BLY_INVALID_STATUS', 'Status inválido.');
  end if;

  -- a empresa nunca pode ficar sem proprietário ativo
  if v_m.role = 'owner' and v_m.status = 'active' and (v_new_role <> 'owner' or v_new_status <> 'active')
     and not exists (select 1 from public.memberships o
                     where o.company_id = v_m.company_id and o.role = 'owner'
                       and o.status = 'active' and o.id <> v_m.id) then
    perform private.fail('BLY_LAST_OWNER', 'A empresa precisa de pelo menos um proprietário ativo.');
  end if;

  update public.memberships set
    role = v_new_role,
    is_professional = coalesce(p_is_professional, is_professional),
    status = v_new_status,
    display_name = case when p_display_name is null then display_name else nullif(trim(p_display_name), '') end
  where id = p_membership;
end $$;

-- ---------------------------------------------------------------------------
-- Ajuste individual de permissão (p_granted null = volta ao padrão do perfil)
-- Quem não é proprietário só concede o que ele mesmo possui.
-- ---------------------------------------------------------------------------
create or replace function public.set_member_permission(
  p_membership uuid, p_permission text, p_granted boolean
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_m public.memberships;
  v_caller_role public.member_role;
begin
  select * into v_m from public.memberships where id = p_membership;
  if v_m.id is null then perform private.fail('BLY_NOT_FOUND', 'Pessoa não encontrada.'); end if;
  perform private.require_permission(v_m.company_id, 'users.manage');
  v_caller_role := private.member_role(v_m.company_id);

  if not exists (select 1 from public.permissions where key = p_permission) then
    perform private.fail('BLY_NOT_FOUND', 'Permissão inexistente.');
  end if;
  if v_m.role = 'owner' then
    perform private.fail('BLY_FORBIDDEN', 'O proprietário sempre tem acesso total.');
  end if;
  if v_caller_role <> 'owner' then
    if v_m.user_id = auth.uid() then
      perform private.fail('BLY_SELF_CHANGE', 'Você não pode alterar as próprias permissões.');
    end if;
    if v_m.role in ('manager','finance')
       or p_permission in ('users.manage','billing.manage','settings.manage','audit.view')
       or (coalesce(p_granted, false) and not private.has_permission(v_m.company_id, p_permission)) then
      perform private.fail('BLY_FORBIDDEN', 'Somente o proprietário pode conceder esta permissão.');
    end if;
  end if;

  if p_granted is null then
    delete from public.member_permission_overrides
    where membership_id = p_membership and permission_key = p_permission;
  else
    insert into public.member_permission_overrides (membership_id, company_id, permission_key, granted)
    values (p_membership, v_m.company_id, p_permission, p_granted)
    on conflict (membership_id, permission_key) do update set granted = excluded.granted;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Unidades em que a pessoa atua (lista vazia = todas)
-- ---------------------------------------------------------------------------
create or replace function public.set_member_units(p_membership uuid, p_units uuid[])
returns void language plpgsql security definer set search_path = '' as $$
declare v_m public.memberships;
begin
  select * into v_m from public.memberships where id = p_membership;
  if v_m.id is null then perform private.fail('BLY_NOT_FOUND', 'Pessoa não encontrada.'); end if;
  perform private.require_permission(v_m.company_id, 'users.manage');
  if exists (select 1 from unnest(coalesce(p_units, '{}')) u(id)
             where not exists (select 1 from public.units x where x.id = u.id and x.company_id = v_m.company_id)) then
    perform private.fail('BLY_FORBIDDEN', 'Unidade não pertence a esta empresa.');
  end if;
  delete from public.membership_units where membership_id = p_membership
    and not (unit_id = any (coalesce(p_units, '{}')));
  insert into public.membership_units (membership_id, unit_id, company_id)
  select p_membership, u, v_m.company_id from unnest(coalesce(p_units, '{}')) u
  on conflict do nothing;
end $$;

-- ---------------------------------------------------------------------------
-- Aceite de termos e política de privacidade (LGPD)
-- ---------------------------------------------------------------------------
create or replace function public.accept_terms(p_version text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_user uuid := private.require_user();
begin
  if coalesce(trim(p_version), '') = '' then
    perform private.fail('BLY_INVALID', 'Versão dos termos obrigatória.');
  end if;
  insert into public.profiles (id, accepted_terms_version, accepted_terms_at)
  values (v_user, p_version, now())
  on conflict (id) do update set accepted_terms_version = excluded.accepted_terms_version,
                                 accepted_terms_at = excluded.accepted_terms_at;
end $$;

-- ---------------------------------------------------------------------------
-- Privilégios das funções
-- ---------------------------------------------------------------------------
revoke all on function public.create_company(text, text, public.company_kind, text[], text, text, text) from public, anon;
revoke all on function public.my_companies() from public, anon;
revoke all on function public.my_permissions(uuid) from public, anon;
revoke all on function public.create_invitation(uuid, text, public.member_role, boolean) from public, anon;
revoke all on function public.revoke_invitation(uuid) from public, anon;
revoke all on function public.accept_invitation(text) from public, anon;
revoke all on function public.invitation_preview(text) from public, anon;
revoke all on function public.update_member(uuid, public.member_role, boolean, public.member_status, text) from public, anon;
revoke all on function public.set_member_permission(uuid, text, boolean) from public, anon;
revoke all on function public.set_member_units(uuid, uuid[]) from public, anon;
revoke all on function public.accept_terms(text) from public, anon;

grant execute on function public.create_company(text, text, public.company_kind, text[], text, text, text) to authenticated;
grant execute on function public.my_companies() to authenticated;
grant execute on function public.my_permissions(uuid) to authenticated;
grant execute on function public.create_invitation(uuid, text, public.member_role, boolean) to authenticated;
grant execute on function public.revoke_invitation(uuid) to authenticated;
grant execute on function public.accept_invitation(text) to authenticated;
grant execute on function public.invitation_preview(text) to authenticated;
grant execute on function public.update_member(uuid, public.member_role, boolean, public.member_status, text) to authenticated;
grant execute on function public.set_member_permission(uuid, text, boolean) to authenticated;
grant execute on function public.set_member_units(uuid, uuid[]) to authenticated;
grant execute on function public.accept_terms(text) to authenticated;

revoke all on function private.fail(text, text), private.require_user(), private.require_permission(uuid, text) from public, anon;
grant execute on function private.fail(text, text), private.require_user(), private.require_permission(uuid, text) to authenticated;
