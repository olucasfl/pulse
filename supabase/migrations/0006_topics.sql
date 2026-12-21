-- Preferências de assunto em texto livre ("mais futebol", "nunca fofoca de famosos").
-- weight: 2 = muito mais, 1 = mais, -1 = menos, -2 = nunca mostrar.
create table public.user_topics (
  user_id uuid not null references auth.users on delete cascade,
  topic text not null check (char_length(topic) between 2 and 60),
  weight smallint not null check (weight in (-2, -1, 1, 2)),
  updated_at timestamptz not null default now(),
  primary key (user_id, topic)
);
alter table public.user_topics enable row level security;
create policy "user_topics: dono" on public.user_topics for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
