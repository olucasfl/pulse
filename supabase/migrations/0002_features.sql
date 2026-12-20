-- Trilhas de estudo, tokens para assistentes (MCP) e vínculo com Telegram.

create table public.tracks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  created_at timestamptz not null default now()
);

create table public.track_entries (
  id uuid primary key default gen_random_uuid(),
  track_id uuid not null references public.tracks on delete cascade,
  item_id uuid not null references public.items on delete cascade,
  position integer not null default 0,
  done boolean not null default false,
  unique (track_id, item_id)
);

create table public.api_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  token_hash text not null unique,
  last_used_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.telegram_links (
  user_id uuid primary key references auth.users on delete cascade,
  link_code text unique,
  chat_id bigint unique,
  daily boolean not null default true,
  linked_at timestamptz
);

alter table public.tracks enable row level security;
alter table public.track_entries enable row level security;
alter table public.api_tokens enable row level security;
alter table public.telegram_links enable row level security;

create policy "tracks: dono" on public.tracks for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "track_entries: dono da trilha" on public.track_entries for all
  using (exists (select 1 from public.tracks t where t.id = track_id and t.user_id = auth.uid()))
  with check (exists (select 1 from public.tracks t where t.id = track_id and t.user_id = auth.uid()));

-- O hash é gravado pelo servidor; o usuário só lista e revoga os próprios.
create policy "api_tokens: ver" on public.api_tokens for select using (user_id = auth.uid());
create policy "api_tokens: criar" on public.api_tokens for insert with check (user_id = auth.uid());
create policy "api_tokens: revogar" on public.api_tokens for delete using (user_id = auth.uid());

create policy "telegram_links: dono" on public.telegram_links for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
