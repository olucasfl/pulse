-- Medida de "quanto estão falando" de cada item de comunidade (buscas, leituras, posts ou comentários,
-- conforme a fonte). Alimenta o ranking "Mais comentados agora" da aba Comunidade. Pode ficar nula.
alter table public.items add column if not exists score integer;
notify pgrst, 'reload schema';
