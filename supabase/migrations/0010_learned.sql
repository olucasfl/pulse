-- Estado dos pesos aprendidos do ranking (recência, afinidade, interesse, duração), em jsonb no perfil.
-- O app funciona sem esta migração: sem a coluna, usa os pesos padrão.
alter table public.profiles add column if not exists learned jsonb;
notify pgrst, 'reload schema';
