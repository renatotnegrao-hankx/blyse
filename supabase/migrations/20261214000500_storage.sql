-- ============================================================================
-- BLYSE — Supabase Storage: arquivos por empresa e avatares
-- Caminho obrigatório: <company_id>/...   e   avatars/<user_id>/...
-- Bloco protegido: ignora em Postgres sem o schema "storage" (testes locais).
-- ============================================================================
do $outer$
begin
  if not exists (select 1 from pg_namespace where nspname = 'storage') then
    raise notice 'schema storage ausente — migração de storage ignorada (ambiente local)';
    return;
  end if;

  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values
    ('company-assets', 'company-assets', false, 5242880, array['image/png','image/jpeg','image/webp','application/pdf']),
    ('avatars',        'avatars',        false, 2097152, array['image/png','image/jpeg','image/webp'])
  on conflict (id) do nothing;

  execute $p$
    create policy company_assets_read on storage.objects for select to authenticated
    using (bucket_id = 'company-assets'
           and private.is_member(((storage.foldername(name))[1])::uuid))
  $p$;
  execute $p$
    create policy company_assets_write on storage.objects for insert to authenticated
    with check (bucket_id = 'company-assets'
           and private.has_permission(((storage.foldername(name))[1])::uuid, 'settings.manage'))
  $p$;
  execute $p$
    create policy company_assets_update on storage.objects for update to authenticated
    using (bucket_id = 'company-assets'
           and private.has_permission(((storage.foldername(name))[1])::uuid, 'settings.manage'))
  $p$;
  execute $p$
    create policy company_assets_delete on storage.objects for delete to authenticated
    using (bucket_id = 'company-assets'
           and private.has_permission(((storage.foldername(name))[1])::uuid, 'settings.manage'))
  $p$;

  execute $p$
    create policy avatars_read on storage.objects for select to authenticated
    using (bucket_id = 'avatars'
           and (((storage.foldername(name))[1])::uuid = (select auth.uid())
                or private.shares_company(((storage.foldername(name))[1])::uuid)))
  $p$;
  execute $p$
    create policy avatars_write on storage.objects for insert to authenticated
    with check (bucket_id = 'avatars' and ((storage.foldername(name))[1])::uuid = (select auth.uid()))
  $p$;
  execute $p$
    create policy avatars_update on storage.objects for update to authenticated
    using (bucket_id = 'avatars' and ((storage.foldername(name))[1])::uuid = (select auth.uid()))
  $p$;
  execute $p$
    create policy avatars_delete on storage.objects for delete to authenticated
    using (bucket_id = 'avatars' and ((storage.foldername(name))[1])::uuid = (select auth.uid()))
  $p$;
end
$outer$;
