-- Pesquisa de preferências do primeiro acesso: guarda as respostas e quando terminou.
alter table public.profiles add column if not exists onboarded_at timestamptz;
alter table public.profiles add column if not exists prefs jsonb;
