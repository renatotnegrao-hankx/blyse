-- ============================================================================
-- Testes de isolamento multiempresa, permissões e auditoria (Fase 1)
-- Executar: ./supabase/tests/run_local.sh   (Postgres local + stub do Supabase)
-- Tudo roda numa transação e é desfeito no final (ROLLBACK).
-- ============================================================================
\set ON_ERROR_STOP 1
begin;

create schema if not exists test;
create table test.results (n serial, ok boolean, name text);
grant usage on schema test to authenticated, anon;
grant all on test.results to authenticated, anon;
grant usage on sequence test.results_n_seq to authenticated, anon;

create function test.ok(p boolean, p_name text) returns void language sql as
  $$ insert into test.results (ok, name) values (coalesce(p, false), p_name) $$;
grant execute on function test.ok(boolean, text) to authenticated, anon;

create function test.as_user(p_id uuid, p_email text) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_id, 'email', p_email, 'role', 'authenticated')::text, true);
end $$;
create function test.as_anon() returns void language plpgsql as $$
begin
  perform set_config('role', 'anon', true);
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
end $$;
create function test.as_admin() returns void language plpgsql as $$
begin
  perform set_config('role', 'none', true);
  perform set_config('request.jwt.claims', '', true);
end $$;
grant execute on function test.as_user(uuid, text), test.as_anon(), test.as_admin() to authenticated, anon;

-- Espera erro com um código BLY_* (hint) ou SQLSTATE
create function test.throws(p_sql text, p_expect text, p_name text) returns void language plpgsql as $$
declare v_hint text; v_state text;
begin
  begin
    execute p_sql;
    perform test.ok(false, p_name || ' (não gerou erro)');
  exception when others then
    get stacked diagnostics v_hint = pg_exception_hint, v_state = returned_sqlstate;
    perform test.ok(v_hint = p_expect or v_state = p_expect, p_name || ' [' || coalesce(nullif(v_hint,''), v_state) || ']');
  end;
end $$;
grant execute on function test.throws(text, text, text) to authenticated, anon;

-- Pessoas (ids fixos só para o teste)
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000000a', 'ana@teste.blyse',   '{"full_name":"Ana Teste"}'),
  ('00000000-0000-0000-0000-00000000000b', 'bia@teste.blyse',   '{"full_name":"Bia Teste"}'),
  ('00000000-0000-0000-0000-00000000000c', 'carla@teste.blyse', '{"full_name":"Carla Teste"}'),
  ('00000000-0000-0000-0000-00000000000d', 'dani@teste.blyse',  '{"full_name":"Dani Teste"}');

select test.ok((select count(*) = 4 from public.profiles), 'profile criado automaticamente no cadastro');

-- Ana cria o Salão A; Bia cria o Studio B
select test.as_user('00000000-0000-0000-0000-00000000000a', 'ana@teste.blyse');
create temp table ids (k text primary key, v uuid);
grant all on ids to authenticated, anon;
insert into ids values ('A', public.create_company('Salão A', 'salao-a', 'establishment', '{cabelo}'));
select test.ok((select count(*) = 1 from public.units where company_id = (select v from ids where k='A') and is_main), 'unidade principal criada');
select test.ok((select role = 'owner' from public.memberships where company_id = (select v from ids where k='A')), 'criador vira proprietário');
select test.throws($$select public.create_company('Outro', 'salao-a')$$, 'BLY_SLUG_TAKEN', 'slug duplicado é recusado');

select test.as_user('00000000-0000-0000-0000-00000000000b', 'bia@teste.blyse');
insert into ids values ('B', public.create_company('Studio B', 'studio-b', 'autonomous', '{unhas}'));
select test.ok((select is_professional from public.memberships where company_id = (select v from ids where k='B')), 'autônomo já é profissional da agenda');

-- ---------------- Isolamento entre empresas ----------------
select test.as_user('00000000-0000-0000-0000-00000000000a', 'ana@teste.blyse');
select test.ok((select count(*) = 1 from public.companies), 'Ana vê só a própria empresa');
select test.ok((select count(*) = 0 from public.companies where id = (select v from ids where k='B')), 'Ana não vê empresa B');
select test.ok((select count(*) = 0 from public.units where company_id = (select v from ids where k='B')), 'Ana não vê unidades de B');
select test.ok((select count(*) = 0 from public.memberships where company_id = (select v from ids where k='B')), 'Ana não vê equipe de B');
select test.ok((select count(*) = 0 from public.profiles where id = '00000000-0000-0000-0000-00000000000b'), 'Ana não vê o perfil de Bia');

with u as (update public.companies set trade_name = 'Hackeado' where id = (select v from ids where k='B') returning 1)
select test.ok((select count(*) = 0 from u), 'Ana não altera empresa B');
select test.throws(format($$insert into public.units (company_id, name) values (%L, 'Invasão')$$, (select v from ids where k='B')), '42501', 'Ana não cria unidade em B');
select test.throws(format($$insert into public.memberships (company_id, user_id, role) values (%L, %L, 'owner')$$, (select v from ids where k='B'), '00000000-0000-0000-0000-00000000000a'), '42501', 'vínculo direto por tabela é bloqueado');
select test.throws(format($$update public.companies set plan_code = 'enterprise' where id = %L$$, (select v from ids where k='A')), '42501', 'plano só muda pelo backend');
select test.throws(format($$select public.create_invitation(%L, 'x@y.com', 'professional')$$, (select v from ids where k='B')), 'BLY_FORBIDDEN', 'Ana não convida em B');

-- ---------------- Convites ----------------
insert into ids values ('tokC', null);
create temp table tok (k text primary key, t text);
grant all on tok to authenticated, anon;
insert into tok values ('C_A', public.create_invitation((select v from ids where k='A'), 'Carla@Teste.Blyse', 'professional'));
insert into tok values ('D_A', public.create_invitation((select v from ids where k='A'), 'dani@teste.blyse', 'manager'));
select test.ok((select count(*) = 2 from public.invitations), 'proprietário vê convites');
select test.ok((select bool_and(length(token_hash) = 64) from public.invitations), 'token salvo apenas como hash');
select test.throws(format($$select public.create_invitation(%L, 'z@z.com', 'owner')$$, (select v from ids where k='A')), 'BLY_INVALID_ROLE', 'não convida proprietário');

select test.as_user('00000000-0000-0000-0000-00000000000d', 'dani@teste.blyse');
select test.ok((select company_name = 'Salão A' and status = 'open' from public.invitation_preview((select t from tok where k='C_A'))), 'prévia do convite com o token');
select test.ok((select count(*) = 0 from public.invitation_preview('xyz')), 'prévia sem token válido não retorna nada');
select test.throws(format($$select public.accept_invitation(%L)$$, (select t from tok where k='C_A')), 'BLY_INVITE_EMAIL', 'convite de outra pessoa é recusado');
select public.accept_invitation((select t from tok where k='D_A'));

select test.as_user('00000000-0000-0000-0000-00000000000c', 'carla@teste.blyse');
select test.ok(public.accept_invitation((select t from tok where k='C_A')) = (select v from ids where k='A'), 'Carla aceita convite');
select test.throws(format($$select public.accept_invitation(%L)$$, (select t from tok where k='C_A')), 'BLY_INVITE_USED', 'convite não é reutilizável');
select test.throws($$select public.accept_invitation('token-falso')$$, 'BLY_INVITE_INVALID', 'token inválido é recusado');

-- ---------------- Perfil PROFISSIONAL ----------------
select test.ok('agenda.view_own' = any (public.my_permissions((select v from ids where k='A'))), 'profissional vê a própria agenda');
select test.ok(not ('finance.view' = any (public.my_permissions((select v from ids where k='A')))), 'profissional não acessa financeiro');
select test.ok((select count(*) = 1 from public.memberships where company_id = (select v from ids where k='A')), 'profissional não lista a equipe toda');
with u as (update public.companies set trade_name = 'X' where id = (select v from ids where k='A') returning 1)
select test.ok((select count(*) = 0 from u), 'profissional não altera dados da empresa');
select test.throws(format($$insert into public.units (company_id, name) values (%L, 'Filial')$$, (select v from ids where k='A')), '42501', 'profissional não cria unidade');
select test.ok((select count(*) = 0 from public.audit_log), 'profissional não lê auditoria');
select test.ok((select count(*) = 0 from public.profiles where id = '00000000-0000-0000-0000-00000000000a'), 'profissional não lê cadastro dos colegas');

-- ---------------- Mesma pessoa em duas empresas ----------------
select test.as_user('00000000-0000-0000-0000-00000000000b', 'bia@teste.blyse');
insert into tok values ('C_B', public.create_invitation((select v from ids where k='B'), 'carla@teste.blyse', 'receptionist'));
select test.as_user('00000000-0000-0000-0000-00000000000c', 'carla@teste.blyse');
select public.accept_invitation((select t from tok where k='C_B'));
select test.ok((select count(*) = 2 from public.my_companies()), 'Carla trabalha em duas empresas');
select test.ok((select count(*) = 1 from public.profiles where id = '00000000-0000-0000-0000-00000000000c'), 'sem cadastro duplicado da profissional');
select test.ok('agenda.view_all' = any (public.my_permissions((select v from ids where k='B'))), 'permissões diferentes por empresa (recepção em B)');
select test.ok(not ('agenda.view_all' = any (public.my_permissions((select v from ids where k='A')))), '... e profissional em A');

-- ---------------- GERENTE e escalonamento ----------------
select test.as_user('00000000-0000-0000-0000-00000000000d', 'dani@teste.blyse');
select test.ok((select count(*) = 3 from public.memberships where company_id = (select v from ids where k='A')), 'gerente vê a equipe');
select test.ok((select count(*) = 3 from public.profiles), 'gerente vê os cadastros da equipe');
select test.throws(format($$update public.units set company_id = %L$$, (select v from ids where k='B')), '42501', 'unidade não muda de empresa');
select test.throws(format($$select public.create_invitation(%L, 'e@e.com', 'receptionist')$$, (select v from ids where k='A')), 'BLY_FORBIDDEN', 'gerente sem users.manage não convida');

select test.as_user('00000000-0000-0000-0000-00000000000a', 'ana@teste.blyse');
select public.set_member_permission((select id from public.memberships where user_id = '00000000-0000-0000-0000-00000000000d'), 'users.manage', true);

select test.as_user('00000000-0000-0000-0000-00000000000d', 'dani@teste.blyse');
select test.ok(length(public.create_invitation((select v from ids where k='A'), 'e@e.com', 'receptionist')) = 64, 'gerente com permissão extra convida recepção');
select test.throws(format($$select public.create_invitation(%L, 'f@f.com', 'finance')$$, (select v from ids where k='A')), 'BLY_FORBIDDEN', 'gerente não convida financeiro');
select test.throws(format($$select public.set_member_permission(%L, 'finance.manage', true)$$,
  (select id from public.memberships where user_id = '00000000-0000-0000-0000-00000000000c' and company_id = (select v from ids where k='A'))),
  'BLY_FORBIDDEN', 'gerente não concede permissão que não tem');
select test.throws(format($$select public.update_member(%L, 'owner')$$,
  (select id from public.memberships where user_id = '00000000-0000-0000-0000-00000000000c' and company_id = (select v from ids where k='A'))),
  'BLY_FORBIDDEN', 'gerente não promove a proprietário');
select test.throws(format($$select public.update_member(%L, null, null, 'suspended')$$,
  (select id from public.memberships where user_id = '00000000-0000-0000-0000-00000000000a')),
  'BLY_FORBIDDEN', 'gerente não suspende o proprietário');

-- ---------------- Proprietário ----------------
select test.as_user('00000000-0000-0000-0000-00000000000a', 'ana@teste.blyse');
select test.throws(format($$select public.update_member(%L, 'manager')$$,
  (select id from public.memberships where user_id = '00000000-0000-0000-0000-00000000000a')),
  'BLY_LAST_OWNER', 'empresa não fica sem proprietário');
select public.update_member((select id from public.memberships where user_id = '00000000-0000-0000-0000-00000000000c' and company_id = (select v from ids where k='A')), null, null, 'suspended');

select test.as_user('00000000-0000-0000-0000-00000000000c', 'carla@teste.blyse');
select test.ok((select count(*) = 1 from public.my_companies()), 'vínculo suspenso perde acesso');
select test.ok((select count(*) = 0 from public.companies where id = (select v from ids where k='A')), 'suspensa não vê empresa A');

-- ---------------- Auditoria ----------------
select test.as_user('00000000-0000-0000-0000-00000000000a', 'ana@teste.blyse');
select test.ok((select count(*) > 0 from public.audit_log where entity = 'memberships' and action = 'update'), 'alterações de vínculo ficam no log');
select test.ok((select count(*) = 0 from public.audit_log where company_id = (select v from ids where k='B')), 'proprietário de A não lê log de B');
select test.ok((select bool_and(not (coalesce(new_data, '{}') ? 'token_hash')) from public.audit_log where entity = 'invitations'), 'log não guarda hash de convite');
select test.throws($$delete from public.audit_log$$, '42501', 'usuário não apaga log');

select test.as_admin();
select test.throws($$update public.audit_log set action = 'x'$$, '42501', 'log é imutável até para admin');

-- ---------------- Anônimo ----------------
select test.as_anon();
select test.throws($$select * from public.companies$$, '42501', 'anônimo não lê empresas');
select test.throws($$select public.my_companies()$$, '42501', 'anônimo não chama RPC');

select test.as_admin();
\echo
\echo ===================== RESULTADO =====================
select n, case when ok then 'PASSOU' else 'FALHOU' end as status, name from test.results order by n;
select count(*) filter (where ok) as passou, count(*) filter (where not ok) as falhou from test.results;
do $$ begin
  if exists (select 1 from test.results where not ok) then raise exception 'HÁ TESTES FALHANDO'; end if;
end $$;
rollback;
