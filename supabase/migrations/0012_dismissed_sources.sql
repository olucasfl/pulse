-- "Não quero essa" nas sugestões de fonte: a fonte dispensada nunca mais é sugerida para essa pessoa.
-- Não apaga nem desliga nada. O app funciona sem esta migração: sem a tabela, o botão só esconde a sugestão até a página recarregar.
create table if not exists public.dismissed_sources (
  user_id uuid not null references auth.users on delete cascade,
  source_id uuid not null references public.sources on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, source_id)
);
alter table public.dismissed_sources enable row level security;
drop policy if exists "dismissed_sources: dono" on public.dismissed_sources;
create policy "dismissed_sources: dono" on public.dismissed_sources for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
notify pgrst, 'reload schema';
