import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getLocalDb } from "./db";

/**
 * Cliente com a mesma forma do supabase-js, só no que o app usa, sobre o Postgres embutido.
 * Cada consulta de usuário roda com o papel `authenticated` e auth.uid() definido: as regras de
 * segurança (RLS) valem aqui como em produção.
 */

interface Result { data: unknown; error: { message: string; code?: string } | null; count?: number | null }
type Relation = { kind: "one" | "many"; table: string; local: string; remote: string };

const REL: Record<string, Record<string, Relation>> = {
  items: { sources: { kind: "one", table: "sources", local: "source_id", remote: "id" } },
  interactions: { items: { kind: "one", table: "items", local: "item_id", remote: "id" } },
  track_entries: { items: { kind: "one", table: "items", local: "item_id", remote: "id" } },
  tracks: { track_entries: { kind: "many", table: "track_entries", local: "id", remote: "track_id" } },
};

const q = (id: string) => `"${id.replace(/"/g, '""')}"`;

function splitTop(s: string): string[] {
  const out: string[] = [];
  let depth = 0, cur = "";
  for (const ch of s) {
    if (ch === "(") depth++;
    if (ch === ")") depth--;
    if (ch === "," && depth === 0) { out.push(cur.trim()); cur = ""; } else cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

let alias = 0;
function selectList(table: string, cols: string, parent: string): string {
  const parts = splitTop(cols || "*");
  return parts.map((p) => {
    const m = /^(\w+)\(([\s\S]*)\)$/.exec(p);
    if (!m) return p === "*" ? `${parent}.*` : `${parent}.${q(p)}`;
    const rel = REL[table]?.[m[1]];
    if (!rel) throw new Error(`Relação desconhecida: ${table}.${m[1]}`);
    const a = `e${++alias}`;
    const inner = selectList(rel.table, m[2], a);
    const where = `${a}.${q(rel.remote)} = ${parent}.${q(rel.local)}`;
    return rel.kind === "one"
      ? `(select row_to_json(s${a}) from (select ${inner} from public.${q(rel.table)} ${a} where ${where}) s${a}) as ${q(m[1])}`
      : `coalesce((select json_agg(row_to_json(s${a})) from (select ${inner} from public.${q(rel.table)} ${a} where ${where}) s${a}), '[]'::json) as ${q(m[1])}`;
  }).join(", ");
}

type Cond = { sql: (p: (v: unknown) => string) => string };

class Builder implements PromiseLike<Result> {
  private op: "select" | "insert" | "upsert" | "update" | "delete" = "select";
  private cols = "*";
  private selectCalled = false;
  private conds: Cond[] = [];
  private orderBy: string[] = [];
  private lim: number | null = null;
  private body: Record<string, unknown>[] = [];
  private patch: Record<string, unknown> = {};
  private conflict: string[] = [];
  private ignoreDup = false;
  private count = false;
  private head = false;
  private singleMode: "one" | "maybe" | null = null;

  constructor(private table: string, private uid: string | null, private admin: boolean) {}

  select(cols = "*", opts?: { count?: "exact"; head?: boolean }) {
    this.cols = cols;
    this.selectCalled = true;
    this.count = opts?.count === "exact";
    this.head = !!opts?.head;
    return this;
  }
  insert(rows: Record<string, unknown> | Record<string, unknown>[]) { this.op = "insert"; this.body = Array.isArray(rows) ? rows : [rows]; return this; }
  upsert(rows: Record<string, unknown> | Record<string, unknown>[], o?: { onConflict?: string; ignoreDuplicates?: boolean }) {
    this.op = "upsert"; this.body = Array.isArray(rows) ? rows : [rows];
    this.conflict = (o?.onConflict ?? "").split(",").map((s) => s.trim()).filter(Boolean);
    this.ignoreDup = !!o?.ignoreDuplicates;
    return this;
  }
  update(patch: Record<string, unknown>) { this.op = "update"; this.patch = patch; return this; }
  delete() { this.op = "delete"; return this; }

  eq(col: string, v: unknown) { this.conds.push({ sql: (p) => `t.${q(col)} = ${p(v)}` }); return this; }
  neq(col: string, v: unknown) { this.conds.push({ sql: (p) => `t.${q(col)} is distinct from ${p(v)}` }); return this; }
  is(col: string, v: null | boolean) { this.conds.push({ sql: () => `t.${q(col)} is ${v === null ? "null" : v ? "true" : "false"}` }); return this; }
  in(col: string, vals: unknown[]) { this.conds.push({ sql: (p) => `t.${q(col)} = any(${p(vals)})` }); return this; }
  gte(col: string, v: unknown) { this.conds.push({ sql: (p) => `t.${q(col)} >= ${p(v)}` }); return this; }
  not(col: string, op: string, v: unknown) {
    if (op === "is" && v === null) this.conds.push({ sql: () => `t.${q(col)} is not null` });
    else throw new Error(`not.${op} não suportado`);
    return this;
  }
  or(expr: string) {
    const parts = splitTop(expr).map((e) => {
      const m = /^(\w+)\.(eq|not\.is)\.(.*)$/.exec(e);
      if (!m) throw new Error(`Filtro or não suportado: ${e}`);
      return (p: (v: unknown) => string) => {
        if (m[2] === "eq") return `t.${q(m[1])} = ${p(m[3] === "true" ? true : m[3] === "false" ? false : m[3])}`;
        return `t.${q(m[1])} is not null`;
      };
    });
    this.conds.push({ sql: (p) => `(${parts.map((f) => f(p)).join(" or ")})` });
    return this;
  }
  order(col: string, o?: { ascending?: boolean }) { this.orderBy.push(`t.${q(col)} ${o?.ascending === false ? "desc" : "asc"}`); return this; }
  limit(n: number) { this.lim = n; return this; }
  maybeSingle() { this.singleMode = "maybe"; return this; }
  private strict = false;
  single() { this.strict = true; return this; }
  // O supabase-js usa isto só para tipos; aqui não faz nada.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  overrideTypes<_T, _O = unknown>() { return this as unknown as this; }
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  returns<_T>() { return this; }

  async run(): Promise<Result> {
    const db = await getLocalDb();
    const params: unknown[] = [];
    const p = (v: unknown) => { params.push(v); return `$${params.length}`; };
    const where = () => (this.conds.length ? ` where ${this.conds.map((c) => c.sql(p)).join(" and ")}` : "");
    const tbl = `public.${q(this.table)}`;
    let sql: string;

    if (this.op === "select") {
      const list = this.head ? "1" : selectList(this.table, this.cols, "t");
      sql = `select ${list} from ${tbl} t${where()}`;
    } else {
      let mut: string;
      if (this.op === "delete") mut = `delete from ${tbl} t${where()} returning t.*`;
      else if (this.op === "update") {
        const keys = Object.keys(this.patch);
        mut = `update ${tbl} t set ${keys.map((k) => `${q(k)} = ${p(this.patch[k])}`).join(", ")}${where()} returning t.*`;
      } else {
        const keys = [...new Set(this.body.flatMap((r) => Object.keys(r)))];
        const values = this.body.map((r) => `(${keys.map((k) => (k in r ? p(r[k]) : "default")).join(", ")})`).join(", ");
        mut = `insert into ${tbl} as t (${keys.map(q).join(", ")}) values ${values}`;
        if (this.op === "upsert") {
          const target = this.conflict.length ? `(${this.conflict.map(q).join(", ")})` : "";
          const upd = keys.filter((k) => !this.conflict.includes(k));
          mut += this.ignoreDup || upd.length === 0 ? ` on conflict ${target} do nothing` : ` on conflict ${target} do update set ${upd.map((k) => `${q(k)} = excluded.${q(k)}`).join(", ")}`;
        }
        mut += " returning t.*";
      }
      sql = this.selectCalled ? `with m as (${mut}) select ${selectList(this.table, this.cols, "t")} from m t` : `with m as (${mut}) select 1 as ok from m`;
    }
    if (this.orderBy.length && this.op === "select") sql += ` order by ${this.orderBy.join(", ")}`;
    if (this.lim != null && this.op === "select") sql += ` limit ${Number(this.lim)}`;

    try {
      const rows = await db.transaction(async (tx) => {
        if (!this.admin) {
          await tx.exec(`set local role ${this.uid ? "authenticated" : "anon"}`);
          await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [this.uid ?? ""]);
        }
        const r = await tx.query(sql, params);
        return r.rows as Record<string, unknown>[];
      });
      const mutatedNoSelect = this.op !== "select" && !this.selectCalled;
      if (this.head) return { data: null, error: null, count: rows.length };
      if (mutatedNoSelect) return { data: null, error: null };
      if (this.singleMode) {
        if (rows.length > 1) return { data: null, error: { message: "Mais de uma linha" } };
        return { data: rows[0] ?? null, error: null };
      }
      return { data: rows, error: null, count: this.count ? rows.length : undefined };
    } catch (e) {
      const err = e as { message?: string; code?: string };
      return { data: null, error: { message: err.message ?? "Erro no banco", code: err.code } };
    }
  }

  // `.single()` do supabase-js: erro se não houver exatamente uma linha.
  async singleRow(): Promise<Result> {
    const r = await this.run();
    if (r.error) return r;
    const row = r.data as Record<string, unknown> | Record<string, unknown>[] | null;
    const one = Array.isArray(row) ? (row.length === 1 ? row[0] : null) : row;
    return one ? { data: one, error: null } : { data: null, error: { message: "Nenhuma linha encontrada" } };
  }

  then<A = Result, B = never>(ok?: ((v: Result) => A | PromiseLike<A>) | null, bad?: ((e: unknown) => B | PromiseLike<B>) | null) {
    return (this.strict ? this.singleRow() : this.run()).then(ok, bad);
  }
}

// ---------- Autenticação local ----------

const hash = (pw: string) => {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${scryptSync(pw, salt, 64).toString("hex")}`;
};
const verify = (pw: string, stored: string) => {
  const [salt, h] = stored.split(":");
  const a = Buffer.from(h, "hex"), b = scryptSync(pw, salt, 64);
  return a.length === b.length && timingSafeEqual(a, b);
};

export interface CookieJar { get(name: string): string | undefined; set(name: string, value: string, maxAge?: number): void; delete(name: string): void }

interface LocalUser { id: string; email: string | null; user_metadata: { display_name?: string }; is_anonymous: boolean }

function makeAuth(jar: CookieJar | null, cookieName: string) {
  const fail = (message: string) => ({ data: { user: null, session: null }, error: { message } });
  const login = async (userId: string) => {
    const db = await getLocalDb();
    const token = randomBytes(32).toString("base64url");
    await db.query("insert into auth.sessions_local (token, user_id) values ($1, $2)", [token, userId]);
    jar?.set(cookieName, token, 60 * 60 * 24 * 60);
    return token;
  };
  const current = async (): Promise<LocalUser | null> => {
    const token = jar?.get(cookieName);
    if (!token) return null;
    const db = await getLocalDb();
    const { rows } = await db.query<{ id: string; email: string | null; raw_user_meta_data: { display_name?: string }; is_anonymous: boolean }>(
      "select u.id, u.email, u.raw_user_meta_data, u.is_anonymous from auth.sessions_local s join auth.users u on u.id = s.user_id where s.token = $1", [token]);
    const r = rows[0];
    return r ? { id: r.id, email: r.email, user_metadata: r.raw_user_meta_data ?? {}, is_anonymous: r.is_anonymous } : null;
  };

  return {
    async getUser() {
      const user = await current();
      return { data: { user }, error: user ? null : { message: "Auth session missing" } };
    },
    async signUp({ email, password, options }: { email: string; password: string; options?: { data?: Record<string, unknown> } }) {
      if (!email || !password) return fail("E-mail e senha são obrigatórios");
      const db = await getLocalDb();
      try {
        const { rows } = await db.query<{ id: string }>(
          "insert into auth.users (email, raw_user_meta_data, password_hash) values ($1, $2, $3) returning id",
          [email.toLowerCase(), JSON.stringify(options?.data ?? {}), hash(password)]);
        const token = await login(rows[0].id);
        return { data: { user: { id: rows[0].id }, session: { access_token: token } }, error: null };
      } catch (e) {
        return fail((e as Error).message.includes("unique") ? "User already registered" : (e as Error).message);
      }
    },
    async signInWithPassword({ email, password }: { email: string; password: string }) {
      const db = await getLocalDb();
      const { rows } = await db.query<{ id: string; password_hash: string | null }>("select id, password_hash from auth.users where email = $1", [email.toLowerCase()]);
      const u = rows[0];
      if (!u?.password_hash || !verify(password, u.password_hash)) return fail("Invalid login credentials");
      const token = await login(u.id);
      return { data: { user: { id: u.id }, session: { access_token: token } }, error: null };
    },
    async signInAnonymously() {
      const db = await getLocalDb();
      const { rows } = await db.query<{ id: string }>("insert into auth.users (is_anonymous) values (true) returning id");
      const token = await login(rows[0].id);
      return { data: { user: { id: rows[0].id }, session: { access_token: token } }, error: null };
    },
    async updateUser({ email, password }: { email?: string; password?: string }) {
      const user = await current();
      if (!user) return fail("Auth session missing");
      const db = await getLocalDb();
      try {
        await db.query("update auth.users set email = coalesce($2, email), password_hash = coalesce($3, password_hash), is_anonymous = false where id = $1",
          [user.id, email?.toLowerCase() ?? null, password ? hash(password) : null]);
      } catch (e) {
        return fail((e as Error).message.includes("unique") ? "E-mail já cadastrado" : (e as Error).message);
      }
      return { data: { user: { id: user.id } }, error: null };
    },
    async signOut() {
      const token = jar?.get(cookieName);
      if (token) await (await getLocalDb()).query("delete from auth.sessions_local where token = $1", [token]);
      jar?.delete(cookieName);
      return { error: null };
    },
    async verifyOtp() {
      return { data: { user: null, session: null }, error: { message: "Confirmação por e-mail não existe no modo local" } };
    },
  };
}

export function createLocalClient(jar: CookieJar | null, cookieName: string): SupabaseClient {
  const auth = makeAuth(jar, cookieName);
  const userId = async () => (await auth.getUser()).data.user?.id ?? null;
  // O Builder precisa do id do usuário antes de rodar; resolvemos na primeira execução.
  const from = (table: string) => {
    const b = new LazyBuilder(table, userId);
    return b;
  };
  return { from, auth } as unknown as SupabaseClient;
}

export function createLocalAdmin(): SupabaseClient {
  return { from: (t: string) => new Builder(t, null, true) } as unknown as SupabaseClient;
}

/** Resolve o usuário só quando a consulta é executada, e repassa a cadeia de chamadas. */
class LazyBuilder implements PromiseLike<Result> {
  private calls: [string, unknown[]][] = [];
  constructor(private table: string, private uid: () => Promise<string | null>) {}
  private rec(name: string, args: unknown[]) { this.calls.push([name, args]); return this; }
  select(...a: unknown[]) { return this.rec("select", a); }
  insert(...a: unknown[]) { return this.rec("insert", a); }
  upsert(...a: unknown[]) { return this.rec("upsert", a); }
  update(...a: unknown[]) { return this.rec("update", a); }
  delete(...a: unknown[]) { return this.rec("delete", a); }
  eq(...a: unknown[]) { return this.rec("eq", a); }
  neq(...a: unknown[]) { return this.rec("neq", a); }
  in(...a: unknown[]) { return this.rec("in", a); }
  is(...a: unknown[]) { return this.rec("is", a); }
  gte(...a: unknown[]) { return this.rec("gte", a); }
  not(...a: unknown[]) { return this.rec("not", a); }
  or(...a: unknown[]) { return this.rec("or", a); }
  order(...a: unknown[]) { return this.rec("order", a); }
  limit(...a: unknown[]) { return this.rec("limit", a); }
  maybeSingle() { return this.rec("maybeSingle", []); }
  single() { return this.rec("__single", []); }
  overrideTypes() { return this; }
  returns() { return this; }
  private async exec(): Promise<Result> {
    const b = new Builder(this.table, await this.uid(), false) as unknown as Record<string, (...a: unknown[]) => unknown> & Builder;
    let wantSingle = false;
    for (const [n, a] of this.calls) {
      if (n === "__single") { wantSingle = true; continue; }
      b[n](...a);
    }
    return wantSingle ? b.singleRow() : b.run();
  }
  then<A = Result, B = never>(ok?: ((v: Result) => A | PromiseLike<A>) | null, bad?: ((e: unknown) => B | PromiseLike<B>) | null) {
    return this.exec().then(ok, bad);
  }
}
