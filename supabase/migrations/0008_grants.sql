-- Permissões das tabelas. Projetos novos do Supabase podem não dar acesso automático
-- à API; sem isso aparece "permission denied for table ...". Todas as tabelas têm RLS ligado.
-- No banco local (sem os papéis do Supabase) não faz nada.
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') and exists (select 1 from pg_roles where rolname = 'authenticated') then
    grant usage on schema public to anon, authenticated, service_role;
    grant select, insert, update, delete on all tables in schema public to authenticated;
    grant all on all tables in schema public to service_role;
    grant usage, select on all sequences in schema public to authenticated, service_role;
    alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;
    alter default privileges in schema public grant all on tables to service_role;
    alter default privileges in schema public grant usage, select on sequences to authenticated, service_role;
  end if;
end $$;
notify pgrst, 'reload schema';
