-- ============================================================================
-- BLYSE — Fase 1 — Isolamento multiempresa e Row Level Security
-- Toda verificação de acesso acontece no banco (regra 15), não só na interface.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- Funções auxiliares (security definer, sem search_path mutável)
-- ---------------------------------------------------------------------------
create or replace function private.is_member(p_company uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.memberships m
    where m.company_id = p_company
      and m.user_id = auth.uid()
      and m.status = 'active'
  )
$$;

create or replace function private.member_role(p_company uuid)
returns public.member_role language sql stable security definer set search_path = '' as $$
  select m.role from public.memberships m
  where m.company_id = p_company and m.user_id = auth.uid() and m.status = 'active'
$$;

-- Permissão efetiva = padrão do perfil, ajustado pelos overrides da pessoa.
-- Proprietário sempre tem acesso total.
create or replace function private.has_permission(p_company uuid, p_key text)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((
    select case
      when m.role = 'owner' then true
      when o.granted is not null then o.granted
      else exists (select 1 from public.role_permissions rp
                   where rp.role = m.role and rp.permission_key = p_key)
    end
    from public.memberships m
    left join public.member_permission_overrides o
      on o.membership_id = m.id and o.permission_key = p_key
    where m.company_id = p_company and m.user_id = auth.uid() and m.status = 'active'
  ), false)
$$;

-- O usuário logado pode ver o cadastro desta pessoa? Só se trabalham na mesma
-- empresa E o usuário tem acesso à equipe dela (profissional não vê dados dos colegas).
create or replace function private.shares_company(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.memberships a
    join public.memberships b on b.company_id = a.company_id
    where a.user_id = auth.uid() and a.status = 'active'
      and b.user_id = p_user and b.status in ('active', 'invited', 'suspended')
      and (private.has_permission(a.company_id, 'team.view')
           or private.has_permission(a.company_id, 'users.manage'))
  )
$$;

revoke all on all functions in schema private from public, anon;
grant execute on function private.is_member(uuid),
                          private.member_role(uuid),
                          private.has_permission(uuid, text),
                          private.shares_company(uuid)
  to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Privilégios de tabela: anon não acessa nada; escrita sensível só por RPC
-- ---------------------------------------------------------------------------
revoke all on public.profiles, public.companies, public.units, public.memberships,
              public.membership_units, public.permissions, public.role_permissions,
              public.member_permission_overrides, public.invitations, public.audit_log
  from anon;

revoke insert, update, delete on public.companies, public.memberships, public.membership_units,
              public.member_permission_overrides, public.invitations, public.audit_log,
              public.permissions, public.role_permissions, public.profiles
  from authenticated;

-- Campos editáveis pelo próprio usuário / pela empresa (plano e status só pelo backend)
grant update (full_name, phone, avatar_path) on public.profiles to authenticated;
grant update (trade_name, legal_name, document, specialties, email, phone, timezone, logo_path, kind, slug)
  on public.companies to authenticated;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.profiles                    enable row level security;
alter table public.companies                   enable row level security;
alter table public.units                       enable row level security;
alter table public.memberships                 enable row level security;
alter table public.membership_units            enable row level security;
alter table public.permissions                 enable row level security;
alter table public.role_permissions            enable row level security;
alter table public.member_permission_overrides enable row level security;
alter table public.invitations                 enable row level security;
alter table public.audit_log                   enable row level security;

-- PROFILES
create policy profiles_select on public.profiles for select to authenticated
  using (id = (select auth.uid()) or private.shares_company(id));
create policy profiles_update_self on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- COMPANIES
create policy companies_select on public.companies for select to authenticated
  using (private.is_member(id));
create policy companies_update on public.companies for update to authenticated
  using (private.has_permission(id, 'settings.manage'))
  with check (private.has_permission(id, 'settings.manage'));

-- UNITS
create policy units_select on public.units for select to authenticated
  using (private.is_member(company_id));
create policy units_insert on public.units for insert to authenticated
  with check (private.has_permission(company_id, 'units.manage'));
revoke update on public.units from authenticated;
grant update (name, zip_code, street, number, complement, district, city, state, latitude, longitude, phone, active)
  on public.units to authenticated;  -- empresa e unidade principal não mudam pelo cliente
create policy units_update on public.units for update to authenticated
  using (private.has_permission(company_id, 'units.manage'))
  with check (private.has_permission(company_id, 'units.manage'));
revoke delete on public.units from authenticated;  -- unidades são desativadas, não apagadas

-- MEMBERSHIPS (escrita somente via RPC)
create policy memberships_select on public.memberships for select to authenticated
  using (
    user_id = (select auth.uid())
    or private.has_permission(company_id, 'team.view')
    or private.has_permission(company_id, 'users.manage')
  );

create policy membership_units_select on public.membership_units for select to authenticated
  using (private.is_member(company_id));

-- CATÁLOGO DE PERMISSÕES (dados de referência, leitura para autenticados)
create policy permissions_select on public.permissions for select to authenticated using (true);
create policy role_permissions_select on public.role_permissions for select to authenticated using (true);

create policy overrides_select on public.member_permission_overrides for select to authenticated
  using (
    private.has_permission(company_id, 'users.manage')
    or exists (select 1 from public.memberships m
               where m.id = membership_id and m.user_id = (select auth.uid()))
  );

-- CONVITES
create policy invitations_select on public.invitations for select to authenticated
  using (private.has_permission(company_id, 'users.manage'));

-- AUDITORIA
create policy audit_select on public.audit_log for select to authenticated
  using (company_id is not null and private.has_permission(company_id, 'audit.view'));
