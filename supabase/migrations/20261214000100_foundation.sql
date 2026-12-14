-- ============================================================================
-- BLYSE — Fase 1 — Fundação multiempresa
-- Tabelas centrais: pessoas (profiles), empresas, unidades, vínculos
-- (memberships), catálogo de permissões, convites e auditoria.
-- ============================================================================

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Tipos
-- ---------------------------------------------------------------------------
create type public.member_role as enum ('owner', 'manager', 'receptionist', 'professional', 'finance');
create type public.member_status as enum ('active', 'invited', 'suspended', 'removed');
create type public.company_kind as enum ('establishment', 'autonomous');
create type public.company_status as enum ('active', 'suspended', 'closed');

-- ---------------------------------------------------------------------------
-- Utilitário: updated_at
-- ---------------------------------------------------------------------------
create or replace function private.touch_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------------------------------------------------------------------------
-- PROFILES — uma pessoa = um cadastro, válido em qualquer empresa (regra 3 e 4)
-- ---------------------------------------------------------------------------
create table public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  full_name    text not null default '' check (char_length(full_name) <= 120),
  email        text,                                  -- espelho de auth.users.email
  phone        text check (phone is null or phone ~ '^\+?[0-9 ()-]{8,20}$'),
  avatar_path  text,
  accepted_terms_version text,
  accepted_terms_at      timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create trigger profiles_touch before update on public.profiles
  for each row execute function private.touch_updated_at();

-- Cria o profile automaticamente quando o usuário se cadastra no Supabase Auth
create or replace function private.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name, email, phone)
  values (
    new.id,
    coalesce(left(new.raw_user_meta_data ->> 'full_name', 120), ''),
    lower(new.email),
    nullif(new.raw_user_meta_data ->> 'phone', '')
  )
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- Mantém o e-mail do profile igual ao do Auth quando a pessoa troca de e-mail
create or replace function private.sync_user_email()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles set email = lower(new.email) where id = new.id;
  return new;
end $$;

create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row when (old.email is distinct from new.email)
  execute function private.sync_user_email();

-- ---------------------------------------------------------------------------
-- COMPANIES — cada estabelecimento com identificador próprio (regra 1)
-- ---------------------------------------------------------------------------
create table public.companies (
  id            uuid primary key default gen_random_uuid(),
  slug          text not null unique check (slug ~ '^[a-z0-9](?:[a-z0-9-]{1,46}[a-z0-9])$'),
  kind          public.company_kind not null default 'establishment',
  trade_name    text not null check (char_length(trade_name) between 2 and 120),
  legal_name    text check (legal_name is null or char_length(legal_name) <= 160),
  document      text check (document is null or document ~ '^[0-9]{11}$|^[0-9]{14}$'),
  specialties   text[] not null default '{}',
  email         text check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone         text check (phone is null or phone ~ '^\+?[0-9 ()-]{8,20}$'),
  timezone      text not null default 'America/Sao_Paulo',
  currency      char(3) not null default 'BRL',
  logo_path     text,
  status        public.company_status not null default 'active',
  plan_code     text not null default 'trial',
  trial_ends_at timestamptz default (now() + interval '14 days'),
  created_by    uuid references auth.users (id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create trigger companies_touch before update on public.companies
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------------
-- UNITS — unidades/filiais de uma empresa
-- ---------------------------------------------------------------------------
create table public.units (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references public.companies (id) on delete cascade,
  name          text not null check (char_length(name) between 2 and 120),
  is_main       boolean not null default false,
  zip_code      text check (zip_code is null or zip_code ~ '^[0-9]{8}$'),
  street        text,
  number        text,
  complement    text,
  district      text,
  city          text,
  state         char(2),
  latitude      numeric(9,6),
  longitude     numeric(9,6),
  phone         text check (phone is null or phone ~ '^\+?[0-9 ()-]{8,20}$'),
  active        boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index units_company_idx on public.units (company_id);
create unique index units_one_main_per_company on public.units (company_id) where is_main;
create trigger units_touch before update on public.units
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------------
-- MEMBERSHIPS — vínculo pessoa ↔ empresa com perfil de acesso
-- Um mesmo profile pode ter vínculos em várias empresas sem duplicar cadastro.
-- ---------------------------------------------------------------------------
create table public.memberships (
  id              uuid primary key default gen_random_uuid(),
  company_id      uuid not null references public.companies (id) on delete cascade,
  user_id         uuid not null references public.profiles (id) on delete cascade,
  role            public.member_role not null,
  is_professional boolean not null default false,  -- atende clientes na agenda
  status          public.member_status not null default 'active',
  display_name    text check (display_name is null or char_length(display_name) <= 80),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (company_id, user_id)
);
create index memberships_user_idx on public.memberships (user_id, company_id) where status = 'active';
create index memberships_company_idx on public.memberships (company_id);
create trigger memberships_touch before update on public.memberships
  for each row execute function private.touch_updated_at();

-- Vínculo opcional a unidades específicas (vazio = todas as unidades)
create table public.membership_units (
  membership_id uuid not null references public.memberships (id) on delete cascade,
  unit_id       uuid not null references public.units (id) on delete cascade,
  company_id    uuid not null references public.companies (id) on delete cascade,
  primary key (membership_id, unit_id)
);
create index membership_units_company_idx on public.membership_units (company_id);

-- ---------------------------------------------------------------------------
-- PERMISSÕES — catálogo, padrão por perfil e ajustes por pessoa
-- ---------------------------------------------------------------------------
create table public.permissions (
  key         text primary key check (key ~ '^[a-z_]+\.[a-z_]+$'),
  module      text not null,
  label       text not null,
  description text not null default ''
);

create table public.role_permissions (
  role           public.member_role not null,
  permission_key text not null references public.permissions (key) on delete cascade,
  primary key (role, permission_key)
);

create table public.member_permission_overrides (
  membership_id  uuid not null references public.memberships (id) on delete cascade,
  company_id     uuid not null references public.companies (id) on delete cascade,
  permission_key text not null references public.permissions (key) on delete cascade,
  granted        boolean not null,
  created_at     timestamptz not null default now(),
  primary key (membership_id, permission_key)
);
create index member_permission_overrides_company_idx on public.member_permission_overrides (company_id);

-- ---------------------------------------------------------------------------
-- CONVITES — o token em claro nunca é armazenado, apenas o hash
-- ---------------------------------------------------------------------------
create table public.invitations (
  id              uuid primary key default gen_random_uuid(),
  company_id      uuid not null references public.companies (id) on delete cascade,
  email           text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  role            public.member_role not null check (role <> 'owner'),
  is_professional boolean not null default false,
  token_hash      text not null unique,
  invited_by      uuid references auth.users (id) on delete set null,
  expires_at      timestamptz not null default (now() + interval '7 days'),
  accepted_at     timestamptz,
  accepted_by     uuid references auth.users (id) on delete set null,
  revoked_at      timestamptz,
  created_at      timestamptz not null default now()
);
create index invitations_company_idx on public.invitations (company_id);
create unique index invitations_one_open_per_email
  on public.invitations (company_id, lower(email))
  where accepted_at is null and revoked_at is null;

-- ---------------------------------------------------------------------------
-- AUDITORIA — append-only (regras 11, 12 e 14)
-- ---------------------------------------------------------------------------
create table public.audit_log (
  id          bigint generated always as identity primary key,
  company_id  uuid,                      -- sem FK: o histórico sobrevive à empresa
  actor_id    uuid,
  action      text not null,             -- insert | update | delete | rpc:<nome>
  entity      text not null,             -- nome da tabela ou recurso
  entity_id   text,
  old_data    jsonb,
  new_data    jsonb,
  created_at  timestamptz not null default now()
);
create index audit_log_company_created_idx on public.audit_log (company_id, created_at desc);

create or replace function private.audit_row()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_company uuid;
  v_id text;
  v_old jsonb := case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) end;
  v_new jsonb := case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) end;
begin
  if tg_op = 'UPDATE' and v_old = v_new then
    return new;
  end if;
  v_company := coalesce((v_new ->> 'company_id')::uuid, (v_old ->> 'company_id')::uuid);
  if tg_table_name = 'companies' then
    v_company := coalesce((v_new ->> 'id')::uuid, (v_old ->> 'id')::uuid);
  end if;
  v_id := coalesce(v_new ->> 'id', v_old ->> 'id', v_new ->> 'membership_id', v_old ->> 'membership_id');
  -- nunca registrar o hash do convite no log
  v_old := v_old - 'token_hash';
  v_new := v_new - 'token_hash';
  insert into public.audit_log (company_id, actor_id, action, entity, entity_id, old_data, new_data)
  values (v_company, auth.uid(), lower(tg_op), tg_table_name, v_id, v_old, v_new);
  return coalesce(new, old);
end $$;

create trigger audit_companies after insert or update or delete on public.companies
  for each row execute function private.audit_row();
create trigger audit_units after insert or update or delete on public.units
  for each row execute function private.audit_row();
create trigger audit_memberships after insert or update or delete on public.memberships
  for each row execute function private.audit_row();
create trigger audit_membership_units after insert or delete on public.membership_units
  for each row execute function private.audit_row();
create trigger audit_overrides after insert or update or delete on public.member_permission_overrides
  for each row execute function private.audit_row();
create trigger audit_invitations after insert or update or delete on public.invitations
  for each row execute function private.audit_row();

-- O log não pode ser alterado nem apagado (nem por engano via service role)
create or replace function private.forbid_audit_mutation()
returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'audit_log é somente inclusão' using errcode = '42501';
end $$;
create trigger audit_log_immutable before update or delete on public.audit_log
  for each row execute function private.forbid_audit_mutation();
