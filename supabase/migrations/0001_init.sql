-- Pulse: esquema inicial. Rode no SQL Editor do Supabase (ou `supabase db push`).

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  display_name text,
  interests text[] not null default '{}',
  created_at timestamptz not null default now()
);

create table public.sources (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('news', 'video', 'podcast')),
  title text not null,
  feed_url text not null unique,
  site_url text,
  category text,
  is_default boolean not null default false,
  created_by uuid references auth.users on delete set null,
  last_fetched_at timestamptz,
  last_error text,
  created_at timestamptz not null default now()
);

create table public.user_sources (
  user_id uuid not null references auth.users on delete cascade,
  source_id uuid not null references public.sources on delete cascade,
  primary key (user_id, source_id)
);

create table public.items (
  id uuid primary key default gen_random_uuid(),
  source_id uuid not null references public.sources on delete cascade,
  kind text not null check (kind in ('news', 'video', 'podcast')),
  guid text not null,
  title text not null,
  url text not null,
  summary text,
  image_url text,
  media_url text,
  embed_id text,
  duration_sec integer,
  published_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (source_id, guid)
);
create index items_published_idx on public.items (published_at desc);

create table public.interactions (
  user_id uuid not null references auth.users on delete cascade,
  item_id uuid not null references public.items on delete cascade,
  liked smallint not null default 0 check (liked in (-1, 0, 1)),
  saved boolean not null default false,
  progress_pct smallint not null default 0 check (progress_pct between 0 and 100),
  opened_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (user_id, item_id)
);

alter table public.profiles enable row level security;
alter table public.sources enable row level security;
alter table public.user_sources enable row level security;
alter table public.items enable row level security;
alter table public.interactions enable row level security;

create policy "profiles: dono" on public.profiles for all
  using (id = auth.uid()) with check (id = auth.uid());

create policy "sources: leitura" on public.sources for select to authenticated using (true);
create policy "sources: criar as proprias" on public.sources for insert to authenticated
  with check (created_by = auth.uid() and is_default = false);

create policy "user_sources: dono" on public.user_sources for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- items: so leitura; a coleta grava com a service role (ignora RLS).
create policy "items: leitura" on public.items for select to authenticated using (true);

create policy "interactions: dono" on public.interactions for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Novo usuario: cria perfil e assina as fontes padrao.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name)
    values (new.id, coalesce(new.raw_user_meta_data ->> 'display_name', split_part(new.email, '@', 1)));
  insert into public.user_sources (user_id, source_id)
    select new.id, s.id from public.sources s where s.is_default;
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();
