-- Escopo do token de assistente: "read" (padrão) só consulta; "write" também avalia e salva.
alter table public.api_tokens
  add column if not exists scope text not null default 'read' check (scope in ('read', 'write'));
