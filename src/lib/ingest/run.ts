import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchText } from "./fetch";
import { parseFeed } from "./rss";
import type { ItemKind, ParsedFeed } from "./types";
import { cleanCommunitySummary } from "./community";

export interface SourceRow {
  id: string;
  kind: ItemKind;
  feed_url: string;
}

const MAX_ITEMS_PER_SOURCE = 30;

export function toRows(source: SourceRow, feed: ParsedFeed) {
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
    }));
}

export async function ingestSource(db: SupabaseClient, source: SourceRow) {
  try {
    const feed = parseFeed(await fetchText(source.feed_url));
    const rows = toRows(source, feed);
    if (rows.length) {
      const { error } = await db.from("items").upsert(rows, { onConflict: "source_id,guid", ignoreDuplicates: true });
      if (error) throw new Error(error.message);
    }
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
  const ids = [...new Set((subs ?? []).map((s) => s.source_id as string))];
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
