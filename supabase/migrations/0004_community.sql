-- Fontes de comunidade (Reddit, Mastodon, Lemmy, Hacker News...) e idioma da fonte para o catálogo.
alter table public.sources drop constraint if exists sources_kind_check;
alter table public.sources add constraint sources_kind_check check (kind in ('news', 'video', 'podcast', 'community'));
alter table public.items drop constraint if exists items_kind_check;
alter table public.items add constraint items_kind_check check (kind in ('news', 'video', 'podcast', 'community'));
alter table public.sources add column if not exists lang text check (lang in ('pt', 'en'));
