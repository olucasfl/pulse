import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "./supabase/admin";
import { resolveSource } from "./ingest/resolve";
import { inferKind } from "./ingest/community";
import { ingestAll, ingestIds, ingestSource } from "./ingest/run";
import { isLocalMode } from "./local/mode";
import type { ItemKind } from "./ingest/types";

const MAX_OWN_SOURCES = 100;

/** Resolve o endereço (link, @canal, r/assunto, perfil), cria a fonte se for nova, coleta na hora e liga para a pessoa. */
export async function addUserSource(db: SupabaseClient, userId: string, input: string, kindHint?: string): Promise<{ id: string; title: string; kind: ItemKind; created: boolean }> {
  const { feedUrl, feed } = await resolveSource(input.trim());
  const kind = inferKind(feedUrl, feed.kind, kindHint ?? "") as ItemKind;
  const { data: existing } = await db.from("sources").select("id, title, kind").eq("feed_url", feedUrl).maybeSingle();
  if (existing) {
    await db.from("user_sources").upsert({ user_id: userId, source_id: existing.id }, { onConflict: "user_id,source_id" });
    return { id: existing.id as string, title: existing.title as string, kind: existing.kind as ItemKind, created: false };
  }
  const { count } = await db.from("sources").select("id", { count: "exact", head: true }).eq("created_by", userId);
  if ((count ?? 0) >= MAX_OWN_SOURCES) throw new Error(`Limite de ${MAX_OWN_SOURCES} fontes próprias. Remova alguma antes.`);
  const title = feed.title || new URL(feedUrl).hostname;
  const { data, error } = await db.from("sources").insert({ kind, title, feed_url: feedUrl, site_url: feed.siteUrl, created_by: userId }).select("id").single();
  if (error) throw new Error(error.message);
  const id = data.id as string;
  await ingestSource(createAdminClient(), { id, kind, feed_url: feedUrl }); // primeira coleta já aqui
  await db.from("user_sources").upsert({ user_id: userId, source_id: id }, { onConflict: "user_id,source_id" });
  return { id, title, kind, created: true };
}

/** Coleta as fontes da pessoa agora (no máximo uma vez a cada 10 min por fonte). */
export async function refreshUserSources(db: SupabaseClient, userId: string, budgetMs = 40_000): Promise<string> {
  if (isLocalMode()) {
    const results = await ingestAll(createAdminClient());
    const ok = results.filter((r) => r.ok).length;
    const items = results.reduce((n, r) => n + (r.ok ? r.items : 0), 0);
    return `${ok} de ${results.length} fontes atualizadas, ${items} itens.`;
  }
  const { data: subs } = await db.from("user_sources").select("source_id").eq("user_id", userId);
  const ids = (subs ?? []).map((r) => r.source_id as string);
  if (ids.length === 0) return "Você não tem fontes ligadas. Abra Fontes e ligue algumas.";
  const { results, skipped } = await ingestIds(createAdminClient(), ids, { budgetMs, cooldownMs: 10 * 60_000 });
  if (results.length === 0) return "Tudo já está atualizado (coletado há poucos minutos).";
  const ok = results.filter((r) => r.ok).length;
  const items = results.reduce((n, r) => n + (r.ok ? r.items : 0), 0);
  return `${ok} de ${results.length} fontes atualizadas, ${items} itens${skipped ? `. ${skipped} já estavam em dia` : ""}.`;
}

export interface PodcastHit { nome: string; autor: string | null; feed: string; generos: string[] }

/** Procura podcasts pelo nome na busca pública da Apple (sem chave). Devolve o endereço do feed, pronto para add_source. */
export async function searchPodcasts(query: string, limit = 5): Promise<PodcastHit[]> {
  const q = query.trim();
  if (q.length < 2 || q.length > 80) throw new Error("Busque por um nome de 2 a 80 caracteres.");
  if (process.env.PULSE_ONLY_LOCAL_FEEDS === "1") throw new Error("Busca de podcasts indisponível (modo de teste).");
  const res = await fetch(`https://itunes.apple.com/search?media=podcast&country=BR&limit=${Math.min(10, Math.max(1, limit))}&term=${encodeURIComponent(q)}`, {
    headers: { "user-agent": "PulseBot/0.1" },
    signal: AbortSignal.timeout(8_000),
  });
  if (!res.ok) throw new Error(`A busca de podcasts não respondeu (HTTP ${res.status}). Tente de novo em instantes.`);
  return parsePodcastSearch(await res.json());
}

export function parsePodcastSearch(json: unknown): PodcastHit[] {
  const rows = (json as { results?: Record<string, unknown>[] } | null)?.results ?? [];
  return rows.flatMap((r) =>
    typeof r.feedUrl === "string" && /^https?:\/\//.test(r.feedUrl)
      ? [{ nome: String(r.collectionName ?? r.trackName ?? ""), autor: typeof r.artistName === "string" ? r.artistName : null, feed: r.feedUrl, generos: Array.isArray(r.genres) ? r.genres.filter((g): g is string => typeof g === "string" && g !== "Podcasts") : [] }]
      : [],
  );
}
