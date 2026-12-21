-- OAuth 2.1 para o MCP: clientes registrados dinamicamente, códigos de autorização (uso único,
-- PKCE) e tokens. Só o hash dos códigos e tokens é guardado. O servidor escreve com a service role;
-- o usuário só enxerga e revoga os próprios acessos.
create table public.oauth_clients (
  client_id text primary key,
  client_name text not null check (char_length(client_name) between 1 and 100),
  redirect_uris text[] not null check (array_length(redirect_uris, 1) between 1 and 10),
  created_at timestamptz not null default now()
);

create table public.oauth_codes (
  code_hash text primary key,
  client_id text not null references public.oauth_clients on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  redirect_uri text not null,
  code_challenge text not null,
  scope text not null check (scope in ('read', 'write')),
  expires_at timestamptz not null,
  used boolean not null default false
);

create table public.oauth_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  client_id text not null references public.oauth_clients on delete cascade,
  code_hash text,
  access_hash text not null unique,
  refresh_hash text not null unique,
  scope text not null check (scope in ('read', 'write')),
  access_expires_at timestamptz not null,
  refresh_expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);
create index oauth_tokens_user_idx on public.oauth_tokens (user_id);
create index oauth_tokens_code_idx on public.oauth_tokens (code_hash);

alter table public.oauth_clients enable row level security;
alter table public.oauth_codes enable row level security;
alter table public.oauth_tokens enable row level security;

-- Nome do aplicativo não é segredo; códigos não têm política (só a service role chega neles).
create policy "oauth_clients: leitura" on public.oauth_clients for select using (true);
create policy "oauth_tokens: ver" on public.oauth_tokens for select using (user_id = auth.uid());
create policy "oauth_tokens: revogar" on public.oauth_tokens for delete using (user_id = auth.uid());
