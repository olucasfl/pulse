import { PGlite } from "@electric-sql/pglite";
import { readdirSync, readFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

/**
 * Postgres embutido (PGlite) para rodar o app sem Supabase. Usa as mesmas migrações da produção.
 * Só o que o Supabase fornece e o Postgres puro não tem (schema auth, auth.uid(), papéis) é simulado aqui.
 */
const STUB = `
create schema if not exists auth;
create table if not exists auth.users (
  id uuid primary key default gen_random_uuid(),
  email text unique,
  raw_user_meta_data jsonb not null default '{}'::jsonb,
  is_anonymous boolean not null default false,
  password_hash text,
  created_at timestamptz not null default now()
);
create table if not exists auth.sessions_local (token text primary key, user_id uuid not null references auth.users on delete cascade, created_at timestamptz not null default now());
create or replace function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
end $$;
grant usage on schema public, auth to authenticated, anon;
create table if not exists public._migrations (name text primary key);
`;

type G = typeof globalThis & { __pulseDb?: Promise<PGlite> };

async function init(): Promise<PGlite> {
  const dir = process.env.PULSE_DATA_DIR ?? join(process.cwd(), ".data", "pgdata");
  if (!dir.startsWith("memory://")) mkdirSync(dir, { recursive: true });
  const db = new PGlite(dir);
  await db.waitReady;
  await db.exec(STUB);

  const mdir = join(process.cwd(), "supabase", "migrations");
  const done = new Set((await db.query<{ name: string }>("select name from public._migrations")).rows.map((r) => r.name));
  for (const f of readdirSync(mdir).filter((n) => n.endsWith(".sql")).sort()) {
    if (done.has(f)) continue;
    await db.exec(readFileSync(join(mdir, f), "utf8"));
    await db.query("insert into public._migrations (name) values ($1)", [f]);
  }
  await db.exec("grant all on all tables in schema public to authenticated; grant select on all tables in schema public to anon;");

  const { rows } = await db.query<{ n: number }>("select count(*)::int n from public.sources");
  if (rows[0].n === 0) await db.exec(readFileSync(join(process.cwd(), "supabase", "seed.sql"), "utf8"));
  return db;
}

/** Uma única instância por processo (sobrevive ao hot reload do `next dev`). */
export function getLocalDb(): Promise<PGlite> {
  const g = globalThis as G;
  g.__pulseDb ??= init();
  return g.__pulseDb;
}
