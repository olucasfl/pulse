import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchText } from "./fetch";
import { parseFeed } from "./rss";
import type { ItemKind, ParsedFeed } from "./types";
import { cleanCommunitySummary } from "./community";
import { fillCovers } from "./og";
import { fetchTrendFeed, isTrendUrl } from "./trends";

export interface SourceRow {
  id: string;
  kind: ItemKind;
  feed_url: string;
}

const MAX_ITEMS_PER_SOURCE = 30;

/** Categoria das fontes de assuntos do momento (Google Em alta, Wikipédia, Bluesky, Mastodon). */
export const TRENDING_CATEGORY = "Em alta";

export function toRows(source: SourceRow, feed: ParsedFeed) {
  const withScore = feed.items.some((i) => i.score != null);
  return feed.items
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
    .slice(0, MAX_ITEMS_PER_SOURCE)
    .map((i) => ({
      source_id: source.id,
      kind: source.kind,
      guid: i.guid,
      title: i.title,
      url: i.url,
      summary: source.kind === "community" ? cleanCommunitySummary(i.summary) : i.summary,
      image_url: i.imageUrl,
      media_url: i.mediaUrl,
      embed_id: i.embedId,
      duration_sec: i.durationSec,
      published_at: i.publishedAt,
      ...(withScore ? { score: i.score ?? null } : {}),
    }));
}

/** false depois que o banco recusa a coluna `score` (migração 0009 ainda não rodou): a coleta segue sem ela. */
let scoreColumn = true;

const withoutScore = (rows: ReturnType<typeof toRows>) => rows.map((r) => Object.fromEntries(Object.entries(r).filter(([k]) => k !== "score")) as (typeof rows)[number]);

async function saveRows(db: SupabaseClient, rows: ReturnType<typeof toRows>) {
  const scored = rows.some((r) => "score" in r);
  // Itens com medida (Em alta, Hacker News) são atualizados a cada coleta; os demais só entram uma vez.
  const useScore = scored && scoreColumn;
  const opts = { onConflict: "source_id,guid", ignoreDuplicates: !useScore };
  if (scored && !scoreColumn) rows = withoutScore(rows);
  let { error } = await db.from("items").upsert(rows, opts);
  if (error && scored && scoreColumn && /score/i.test(error.message)) {
    scoreColumn = false;
    ({ error } = await db.from("items").upsert(withoutScore(rows), { ...opts, ignoreDuplicates: true }));
  }
  if (error) throw new Error(error.message);
}

/** Notícias costumam vir sem capa no feed, mas a página tem uma (og:image). Só buscamos para o que ainda não tem. */
async function addCovers(db: SupabaseClient, source: SourceRow, rows: ReturnType<typeof toRows>) {
  const { data: have } = await db.from("items").select("guid, image_url").eq("source_id", source.id).in("guid", rows.map((r) => r.guid));
  const known = new Map((have ?? []).map((r) => [r.guid as string, r.image_url as string | null]));
  // Item já salvo com capa: não mexe. Item já salvo sem capa: tenta de novo (e atualiza abaixo).
  const todo = rows.filter((r) => !r.image_url && !known.get(r.guid));
  await fillCovers(todo);
  for (const r of todo) {
    if (r.image_url && known.has(r.guid)) await db.from("items").update({ image_url: r.image_url }).eq("source_id", source.id).eq("guid", r.guid);
  }
}

export async function ingestSource(db: SupabaseClient, source: SourceRow, timeoutMs?: number) {
  try {
    const feed = isTrendUrl(source.feed_url) ? await fetchTrendFeed(source.feed_url, timeoutMs) : parseFeed(await fetchText(source.feed_url, timeoutMs));
    const rows = toRows(source, feed);
    // Shorts que já tinham sido salvos antes desta regra: saem.
    if (feed.shorts?.length) await db.from("items").delete().eq("source_id", source.id).in("embed_id", feed.shorts);
    if (source.kind === "news" && rows.length) await addCovers(db, source, rows);
    if (rows.length) await saveRows(db, rows);
    await db.from("sources").update({ last_fetched_at: new Date().toISOString(), last_error: null }).eq("id", source.id);
    return { id: source.id, ok: true as const, items: rows.length };
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    await db.from("sources").update({ last_fetched_at: new Date().toISOString(), last_error: message.slice(0, 300) }).eq("id", source.id);
    return { id: source.id, ok: false as const, error: message };
  }
}

/** Coleta todas as fontes, poucas por vez para não estourar o tempo da função. */
export async function ingestAll(db: SupabaseClient, concurrency = 5) {
  // O catálogo é grande: só coletamos as fontes que alguém realmente assina.
  const { data: subs, error: subsError } = await db.from("user_sources").select("source_id");
  if (subsError) throw new Error(subsError.message);
  // As fontes "Em alta" alimentam o bloco da Comunidade para todo mundo: são coletadas mesmo sem assinante.
  const { data: hot } = await db.from("sources").select("id").eq("category", TRENDING_CATEGORY);
  const ids = [...new Set([...(subs ?? []).map((s) => s.source_id as string), ...(hot ?? []).map((s) => s.id as string)])];
  if (ids.length === 0) return [] as Awaited<ReturnType<typeof ingestSource>>[];
  const { data, error } = await db.from("sources").select("id, kind, feed_url").in("id", ids);
  if (error) throw new Error(error.message);
  const queue = [...(data as SourceRow[])];
  const results: Awaited<ReturnType<typeof ingestSource>>[] = [];
  await Promise.all(
    Array.from({ length: Math.min(concurrency, queue.length) }, async () => {
      for (let s = queue.shift(); s; s = queue.shift()) results.push(await ingestSource(db, s));
    }),
  );
  return results;
}

/**
 * Coleta só estas fontes, na ordem dada, com limite de tempo total (a função do Vercel tem prazo).
 * Fontes coletadas há pouco (cooldownMs) são puladas: ninguém consegue martelar um site por aqui.
 */
export async function ingestIds(db: SupabaseClient, ids: string[], opts: { concurrency?: number; budgetMs?: number; cooldownMs?: number } = {}) {
  const { concurrency = 8, budgetMs = 40_000, cooldownMs = 0 } = opts;
  if (ids.length === 0) return { results: [] as Awaited<ReturnType<typeof ingestSource>>[], skipped: 0 };
  const { data, error } = await db.from("sources").select("id, kind, feed_url, last_fetched_at").in("id", ids);
  if (error) throw new Error(error.message);
  const rows = new Map((data ?? []).map((r) => [r.id as string, r]));
  const fresh = (t: unknown) => cooldownMs > 0 && typeof t === "string" && Date.now() - new Date(t).getTime() < cooldownMs;
  const queue = ids.flatMap((id) => { const r = rows.get(id); return r && !fresh(r.last_fetched_at) ? [r as SourceRow] : []; });
  const skipped = ids.length - queue.length;
  const deadline = Date.now() + budgetMs;
  const results: Awaited<ReturnType<typeof ingestSource>>[] = [];
  await Promise.all(
    Array.from({ length: Math.min(concurrency, queue.length) }, async () => {
      for (let src = queue.shift(); src && Date.now() < deadline; src = queue.shift()) results.push(await ingestSource(db, src, 7_000));
    }),
  );
  return { results, skipped };
}

let lastBackfill = 0;

/** Pega as notícias mais novas que ainda estão sem capa (de qualquer fonte) e tenta achar a imagem. Roda depois da resposta, com trava de tempo. */
export async function backfillCovers(db: SupabaseClient, opts: { limit?: number; budgetMs?: number; minGapMs?: number } = {}): Promise<number> {
  const { limit = 40, budgetMs = 45_000, minGapMs = 15_000 } = opts;
  if (Date.now() - lastBackfill < minGapMs) return 0;
  lastBackfill = Date.now();
  const { data } = await db
    .from("items")
    .select("id, url, image_url, sources!inner(kind)")
    .is("image_url", null)
    .eq("sources.kind", "news")
    .order("published_at", { ascending: false })
    .limit(limit * 4);
  // Amostra aleatória entre as mais novas: as que nunca dão certo não podem travar a fila das outras.
  const pool = (data ?? []) as unknown as { id: string; url: string; image_url: string | null }[];
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  const rows = pool.slice(0, limit);
  if (!rows.length) return 0;
  const filled = await fillCovers(rows, { max: limit, budgetMs, concurrency: 4 });
  for (const r of rows) if (r.image_url) await db.from("items").update({ image_url: r.image_url }).eq("id", r.id);
  return filled;
}
