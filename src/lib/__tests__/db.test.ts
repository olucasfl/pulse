import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";

// Postgres real em memória. Simula só o que o Supabase fornece: schema auth, auth.uid() e as roles.
const SUPABASE_STUB = `
create schema auth;
create table auth.users (id uuid primary key default gen_random_uuid(), email text, raw_user_meta_data jsonb default '{}'::jsonb);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create role authenticated nologin;
create role anon nologin;
grant usage on schema public, auth to authenticated, anon;
alter default privileges in schema public grant all on tables to authenticated;
`;

let db: PGlite;
const A = "11111111-1111-1111-1111-111111111111";
const B = "22222222-2222-2222-2222-222222222222";

async function as(user: string | null, fn: () => Promise<unknown>) {
  await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${user ?? ""}', false);`);
  try {
    return await fn();
  } finally {
    await db.exec("reset role;");
  }
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(SUPABASE_STUB);
  const dir = join(process.cwd(), "supabase/migrations");
  for (const f of readdirSync(dir).sort()) await db.exec(readFileSync(join(dir, f), "utf8"));
  await db.exec(readFileSync(join(process.cwd(), "supabase/seed.sql"), "utf8"));
  await db.exec(`insert into auth.users (id, email) values ('${A}', 'a@x.com'), ('${B}', 'b@x.com');`);
});

describe("esquema e RLS", () => {
  it("novo usuário ganha perfil e assina as fontes padrão (trigger)", async () => {
    const p = await db.query<{ n: string }>(`select count(*) n from public.profiles where id = '${A}'`);
    const s = await db.query<{ n: string }>(`select count(*) n from public.user_sources where user_id = '${A}'`);
    const d = await db.query<{ n: string }>(`select count(*) n from public.sources where is_default`);
    expect(Number(p.rows[0].n)).toBe(1);
    expect(Number(s.rows[0].n)).toBe(Number(d.rows[0].n));
    expect(Number(d.rows[0].n)).toBeGreaterThan(0);
  });

  it("usuário só enxerga as próprias interações", async () => {
    const src = (await db.query<{ id: string }>(`select id from public.sources limit 1`)).rows[0].id;
    const item = (await db.query<{ id: string }>(`insert into public.items (source_id, kind, guid, title, url) values ('${src}','news','g1','t','https://x') returning id`)).rows[0].id;
    await as(A, () => db.exec(`insert into public.interactions (user_id, item_id, liked) values ('${A}','${item}',1)`));
    const seenByB = (await as(B, () => db.query(`select * from public.interactions`))) as { rows: unknown[] };
    expect(seenByB.rows).toHaveLength(0);
    const seenByA = (await as(A, () => db.query(`select * from public.interactions`))) as { rows: unknown[] };
    expect(seenByA.rows).toHaveLength(1);
  });

  it("usuário não grava interação em nome de outro", async () => {
    const item = (await db.query<{ id: string }>(`select id from public.items limit 1`)).rows[0].id;
    await expect(as(B, () => db.exec(`insert into public.interactions (user_id, item_id) values ('${A}','${item}')`))).rejects.toThrow();
  });

  it("usuário comum não grava itens nem cria fonte padrão", async () => {
    const src = (await db.query<{ id: string }>(`select id from public.sources limit 1`)).rows[0].id;
    await expect(as(A, () => db.exec(`insert into public.items (source_id, kind, guid, title, url) values ('${src}','news','g2','t','https://x')`))).rejects.toThrow();
    await expect(as(A, () => db.exec(`insert into public.sources (kind,title,feed_url,is_default,created_by) values ('news','x','https://f',true,'${A}')`))).rejects.toThrow();
  });

  it("usuário cria a própria fonte e assina; não assina por outro", async () => {
    await as(A, () => db.exec(`insert into public.sources (kind,title,feed_url,created_by) values ('news','Minha','https://minha/feed','${A}')`));
    const id = (await db.query<{ id: string }>(`select id from public.sources where feed_url='https://minha/feed'`)).rows[0].id;
    await as(A, () => db.exec(`insert into public.user_sources values ('${A}','${id}')`));
    await expect(as(B, () => db.exec(`insert into public.user_sources values ('${A}','${id}')`))).rejects.toThrow();
  });

  it("item é único por fonte e guid", async () => {
    const src = (await db.query<{ id: string }>(`select id from public.sources limit 1`)).rows[0].id;
    await expect(db.exec(`insert into public.items (source_id, kind, guid, title, url) values ('${src}','news','g1','t','https://x')`)).rejects.toThrow();
  });

  it("trilhas: só o dono vê e mexe nas entradas", async () => {
    const item = (await db.query<{ id: string }>(`select id from public.items limit 1`)).rows[0].id;
    await as(A, () => db.exec(`insert into public.tracks (id, user_id, title) values ('aaaaaaaa-0000-0000-0000-000000000001','${A}','História')`));
    await as(A, () => db.exec(`insert into public.track_entries (track_id, item_id) values ('aaaaaaaa-0000-0000-0000-000000000001','${item}')`));
    const seenByB = (await as(B, () => db.query(`select * from public.track_entries`))) as { rows: unknown[] };
    expect(seenByB.rows).toHaveLength(0);
    await expect(as(B, () => db.exec(`insert into public.track_entries (track_id, item_id, position) values ('aaaaaaaa-0000-0000-0000-000000000001','${item}', 9)`))).rejects.toThrow();
    await expect(as(B, () => db.exec(`insert into public.tracks (user_id, title) values ('${A}','invasão')`))).rejects.toThrow();
  });

  it("tokens de API: cada um vê e cria só os seus; hash é único", async () => {
    await as(A, () => db.exec(`insert into public.api_tokens (user_id, name, token_hash) values ('${A}','Cursor','h1')`));
    const seenByB = (await as(B, () => db.query(`select * from public.api_tokens`))) as { rows: unknown[] };
    expect(seenByB.rows).toHaveLength(0);
    await expect(as(B, () => db.exec(`insert into public.api_tokens (user_id, name, token_hash) values ('${A}','x','h2')`))).rejects.toThrow();
    await expect(as(A, () => db.exec(`insert into public.api_tokens (user_id, name, token_hash) values ('${A}','dup','h1')`))).rejects.toThrow();
    await as(B, () => db.exec(`delete from public.api_tokens where user_id = '${A}'`)); // não apaga o de A
    const still = (await db.query<{ n: string }>(`select count(*) n from public.api_tokens`)).rows[0].n;
    expect(Number(still)).toBe(1);
  });

  it("telegram_links: isolado por usuário", async () => {
    await as(A, () => db.exec(`insert into public.telegram_links (user_id, link_code) values ('${A}','abc')`));
    const seenByB = (await as(B, () => db.query(`select * from public.telegram_links`))) as { rows: unknown[] };
    expect(seenByB.rows).toHaveLength(0);
  });

  it("oauth_tokens: cada um vê e revoga só os seus; códigos ficam inacessíveis", async () => {
    await db.exec(`insert into public.oauth_clients (client_id, client_name, redirect_uris) values ('c1','App','{https://a.example/cb}')`);
    await db.exec(`insert into public.oauth_tokens (id, user_id, client_id, access_hash, refresh_hash, scope, access_expires_at, refresh_expires_at) values
      ('aaaaaaaa-0000-0000-0000-0000000000a1','${A}','c1','ha','ra','read', now(), now()),
      ('bbbbbbbb-0000-0000-0000-0000000000b1','${B}','c1','hb','rb','read', now(), now())`);
    const seen = (await as(A, () => db.query<{ id: string }>(`select id from public.oauth_tokens`))) as { rows: { id: string }[] };
    expect(seen.rows.map((r) => r.id)).toEqual(["aaaaaaaa-0000-0000-0000-0000000000a1"]);
    await as(A, () => db.exec(`delete from public.oauth_tokens where id = 'bbbbbbbb-0000-0000-0000-0000000000b1'`));
    expect(Number((await db.query<{ n: string }>(`select count(*) n from public.oauth_tokens`)).rows[0].n)).toBe(2);
    await as(A, () => db.exec(`delete from public.oauth_tokens where id = 'aaaaaaaa-0000-0000-0000-0000000000a1'`));
    expect(Number((await db.query<{ n: string }>(`select count(*) n from public.oauth_tokens`)).rows[0].n)).toBe(1);
    const codes = (await as(A, () => db.query(`select * from public.oauth_codes`))) as { rows: unknown[] };
    expect(codes.rows).toHaveLength(0);
  });
});
