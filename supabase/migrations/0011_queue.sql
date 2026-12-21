-- "Ver depois": fila temporária por pessoa. Diferente de salvar, o item sai da fila quando é concluído.
-- O app funciona sem esta migração: sem a coluna, o botão "Ver depois" simplesmente não guarda nada.
alter table public.interactions add column if not exists queued_at timestamptz;
create index if not exists interactions_queue_idx on public.interactions (user_id, queued_at) where queued_at is not null;
notify pgrst, 'reload schema';
