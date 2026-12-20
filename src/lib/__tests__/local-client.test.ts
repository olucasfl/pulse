import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createLocalAdmin, createLocalClient, type CookieJar } from "../local/client";

const dir = mkdtempSync(join(tmpdir(), "pulse-local-"));
const jar = (): CookieJar => {
  const m = new Map<string, string>();
  return { get: (n) => m.get(n), set: (n, v) => void m.set(n, v), delete: (n) => void m.delete(n) };
};
const client = () => createLocalClient(jar(), "t");

beforeAll(() => { process.env.PULSE_DATA_DIR = dir; });
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe("cliente local (substituto do Supabase)", () => {
  it("cadastro, sessão, login e senha errada", async () => {
    const c = client();
    const up = await c.auth.signUp({ email: "a@t.dev", password: "senha-forte-1" });
    expect(up.error).toBeNull();
    expect((await c.auth.getUser()).data.user?.email).toBe("a@t.dev");
    await c.auth.signOut();
    expect((await c.auth.getUser()).data.user).toBeNull();
    expect((await c.auth.signInWithPassword({ email: "a@t.dev", password: "errada-errada" })).error).toBeTruthy();
    expect((await c.auth.signInWithPassword({ email: "a@t.dev", password: "senha-forte-1" })).error).toBeNull();
    expect((await c.auth.signUp({ email: "a@t.dev", password: "senha-forte-1" })).error).toBeTruthy();
  });

  it("o trigger de cadastro cria o perfil e assina as fontes padrão", async () => {
    const c = client();
    await c.auth.signUp({ email: "b@t.dev", password: "senha-forte-1" });
    const { data: profile } = await c.from("profiles").select("*").maybeSingle();
    expect(profile).toBeTruthy();
    const { data: subs } = await c.from("user_sources").select("source_id");
    expect((subs ?? []).length).toBeGreaterThan(0);
  });

  it("RLS: um usuário não enxerga nem altera dados de outro", async () => {
    const a = client(); const b = client();
    await a.auth.signUp({ email: "c@t.dev", password: "senha-forte-1" });
    await b.auth.signUp({ email: "d@t.dev", password: "senha-forte-1" });
    const aId = (await a.auth.getUser()).data.user!.id;
    const ins = await a.from("tracks").insert({ user_id: aId, title: "Só da C" }).select("id").single();
    expect(ins.error).toBeNull();
    expect((await b.from("tracks").select("id")).data).toHaveLength(0);
    await b.from("tracks").delete().eq("id", ins.data!.id);
    expect((await a.from("tracks").select("id")).data).toHaveLength(1);
    const forged = await b.from("tracks").insert({ title: "x", user_id: aId });
    expect(forged.error).toBeTruthy();
  });

  it("upsert, filtros, ordenação, limite e contagem", async () => {
    const admin = createLocalAdmin();
    const { data: src } = await admin.from("sources").select("id").limit(1).single();
    const row = (n: number) => ({ source_id: src!.id, guid: `e${n}`, kind: "news", title: `T${n}`, url: `http://x/${n}`, published_at: new Date(2026, 0, n).toISOString() });
    expect((await admin.from("items").upsert([row(1), row(2), row(3)], { onConflict: "source_id,guid" })).error).toBeNull();
    expect((await admin.from("items").upsert([{ ...row(2), title: "T2 novo" }], { onConflict: "source_id,guid" })).error).toBeNull();
    const { data } = await admin.from("items").select("title").eq("source_id", src!.id).in("guid", ["e1", "e2", "e3"]).order("published_at", { ascending: false }).limit(2);
    expect(data!.map((r) => r.title)).toEqual(["T3", "T2 novo"]);
    const { count } = await admin.from("items").select("id", { count: "exact", head: true }).eq("source_id", src!.id);
    expect(count).toBeGreaterThanOrEqual(3);
  });

  it("embeds: trilha com entradas e itens", async () => {
    const admin = createLocalAdmin();
    const c = client();
    await c.auth.signUp({ email: "e@t.dev", password: "senha-forte-1" });
    const { data: item } = await admin.from("items").select("id").limit(1).single();
    const { data: tr } = await c.from("tracks").insert({ user_id: (await c.auth.getUser()).data.user!.id, title: "Trilha" }).select("id").single();
    await c.from("track_entries").insert({ track_id: tr!.id, item_id: item!.id, position: 0 });
    const { data } = await c.from("tracks").select("id, title, track_entries(id, position, done, items(id, title))");
    expect((data as unknown as { track_entries: { items: { id: string } }[] }[])[0].track_entries[0].items.id).toBe(item!.id);
  });
});
