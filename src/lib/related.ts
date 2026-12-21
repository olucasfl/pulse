import type { SupabaseClient } from "@supabase/supabase-js";
import { COLUMNS, loadStates, toEntry, type Row } from "./data";
import { tokenize } from "./interest";
import type { FeedEntry } from "./types";

const WINDOW_DAYS: Record<FeedEntry["kind"], number> = { news: 10, community: 10, video: 60, podcast: 60 };

export interface Related {
  related: FeedEntry[];
  same: FeedEntry[];
}

/** Um item pelo id, já com o estado do usuário (curtir, salvar, progresso). */
export async function getEntry(db: SupabaseClient, userId: string, id: string): Promise<FeedEntry | null> {
  const { data } = await db.from("items").select(COLUMNS).eq("id", id).maybeSingle<Row>();
  if (!data) return null;
  const states = await loadStates(db, userId);
  return toEntry(data, states.get(id));
}

/** Parecido: palavras e pares de palavras em comum no título e no resumo, mesma área e recência. */
export function similarity(a: { title: string; summary?: string | null }, b: { title: string; summary?: string | null }): number {
  const ta = tokenize(`${a.title} ${a.title} ${a.summary ?? ""}`);
  const tb = tokenize(`${b.title} ${b.summary ?? ""}`);
  const w = new Set(tb.words);
  const g = new Set(tb.bigrams);
  return ta.words.filter((x) => w.has(x)).length + 2 * ta.bigrams.filter((x) => g.has(x)).length;
}

/** "Relacionados" (parecidos de outras fontes, com complemento recente) e "Da mesma fonte". Sem tabela nova: só leitura. */
export async function getRelated(db: SupabaseClient, userId: string, base: FeedEntry): Promise<Related> {
  const since = new Date(Date.now() - WINDOW_DAYS[base.kind] * 86_400_000).toISOString();
  const [pool, sameRes, states] = await Promise.all([
    db.from("items").select(COLUMNS).eq("kind", base.kind).neq("id", base.id).neq("source_id", base.sourceId).gte("published_at", since).order("published_at", { ascending: false }).limit(150).overrideTypes<Row[], { merge: false }>(),
    db.from("items").select(COLUMNS).eq("source_id", base.sourceId).neq("id", base.id).order("published_at", { ascending: false }).limit(12).overrideTypes<Row[], { merge: false }>(),
    loadStates(db, userId),
  ]);
  const scored = (pool.data ?? []).map((r, i) => ({ r, s: similarity(base, r), i }));
  const hits = scored.filter((x) => x.s > 0).sort((a, b) => b.s - a.s || a.i - b.i);
  const rest = scored.filter((x) => x.s === 0);
  const related = [...hits, ...rest].slice(0, 10).map((x) => toEntry(x.r, states.get(x.r.id)));
  const same = (sameRes.data ?? []).map((r) => toEntry(r, states.get(r.id)));
  return { related, same };
}
