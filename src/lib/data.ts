import type { SupabaseClient } from "@supabase/supabase-js";
import { affinityFromStates, pickBriefing, rankWithMeta, storyCoverage, type ItemState } from "./rank";
import { briefingMix, validateAnswers, type Answers } from "./onboarding";
import { loadTopics, matchesTopic, normalize, type Topic } from "./topics";
import { BASE_WEIGHTS, buildProfile, EMPTY_PROFILE, interestReason, learnWeights, parseLearned, suggestSources, weightsForToday, type Profile, type Signal, type Suggestion, type Weights } from "./interest";
import { fixTrendsUrl, heatMap, metricLabel, topCommented } from "./community-rank";
import type { FeedEntry } from "./types";

/** Janela e limite por tipo: vídeos e podcasts saem de vez em quando e não podem perder a vaga para o fluxo de notícias. */
const PER_KIND: { kind: FeedEntry["kind"]; days: number; limit: number }[] = [
  { kind: "news", days: 10, limit: 150 },
  { kind: "community", days: 10, limit: 80 },
  { kind: "video", days: 45, limit: 80 },
  { kind: "podcast", days: 45, limit: 60 },
];
/** Fontes de assuntos do momento (Google Em alta, Wikipédia, Bluesky, Mastodon). */
const TRENDING_CATEGORY = "Em alta";
const TRENDING_HOURS = 36;
const TRENDING_TOTAL = 12;

export interface Row {
  id: string;
  source_id: string;
  kind: FeedEntry["kind"];
  title: string;
  url: string;
  summary: string | null;
  image_url: string | null;
  media_url: string | null;
  embed_id: string | null;
  duration_sec: number | null;
  published_at: string;
  sources: { title: string; lang: "pt" | "en" | null; category?: string | null } | null;
}

export function toEntry(r: Row, st?: ItemState): FeedEntry {
  return {
    id: r.id,
    sourceId: r.source_id,
    sourceTitle: r.sources?.title ?? "",
    sourceCategory: r.sources?.category ?? null,
    lang: r.sources?.lang ?? null,
    kind: r.kind,
    title: r.title,
    url: fixTrendsUrl(r.url, r.title),
    summary: r.summary,
    imageUrl: r.image_url,
    mediaUrl: r.media_url,
    embedId: r.embed_id,
    durationSec: r.duration_sec,
    // No banco local a data pode vir como Date: sempre devolvemos texto ISO.
    publishedAt: new Date(r.published_at).toISOString(),
    liked: st?.liked ?? 0,
    saved: st?.saved ?? false,
    progressPct: st?.progressPct ?? 0,
  };
}

export const COLUMNS = "id, source_id, kind, title, url, summary, image_url, media_url, embed_id, duration_sec, published_at, sources(title, lang, category)";

export async function loadStates(db: SupabaseClient, userId: string): Promise<Map<string, ItemState>> {
  const { data } = await db.from("interactions").select("item_id, liked, saved, progress_pct").eq("user_id", userId);
  return new Map(
    (data ?? []).map((r) => [r.item_id as string, { liked: r.liked as -1 | 0 | 1, saved: r.saved as boolean, progressPct: r.progress_pct as number }]),
  );
}

/** Itens das fontes que o usuário assina, ordenados pelo ranking dele. */
export async function getRankedFeed(db: SupabaseClient, userId: string): Promise<FeedEntry[]> {
  const { data: subs } = await db.from("user_sources").select("source_id").eq("user_id", userId);
  const sourceIds = (subs ?? []).map((s) => s.source_id as string);
  if (sourceIds.length === 0) return [];

  const parts = await Promise.all(
    PER_KIND.map(({ kind, days, limit }) =>
      db
        .from("items")
        .select(COLUMNS)
        .in("source_id", sourceIds)
        .eq("kind", kind)
        .gte("published_at", new Date(Date.now() - days * 86_400_000).toISOString())
        .order("published_at", { ascending: false })
        .limit(limit)
        .overrideTypes<Row[], { merge: false }>(),
    ),
  );
  const data = parts.flatMap((p) => p.data ?? []);

  const [states, topics, learning] = await Promise.all([loadStates(db, userId), loadTopics(db, userId), loadLearning(db, userId)]);
  const { profile, weights } = learning;
  const rows = data ?? [];
  const { items: ranked, explored } = rankWithMeta(
    rows.map((r) => ({ ...r, id: r.id, sourceId: r.source_id, publishedAt: r.published_at, title: r.title, kind: r.kind, text: `${r.title} ${r.summary ?? ""} ${r.sources?.title ?? ""}`, category: r.sources?.category ?? null, durationSec: r.duration_sec })),
    {
      now: new Date(),
      states,
      sourceAffinity: affinityFromStates(rows.map((r) => ({ id: r.id, sourceId: r.source_id })), states),
      daySeed: new Date().toISOString().slice(0, 10),
      topics,
      interest: profile,
      weights,
      mix: true,
      coverage: storyCoverage(rows.map((r) => ({ id: r.id, sourceId: r.source_id, kind: r.kind, title: r.title }))),
    },
  );
  return ranked.map((r) => ({ ...toEntry(r, states.get(r.id)), why: whyLabel({ id: r.id, text: r.text, sourceId: r.source_id, sourceTitle: r.sources?.title, category: r.sources?.category ?? null }, profile, topics, explored) }));
}

/** De onde veio a recomendação, para mostrar no cartão: parecido, mesmo canal, assunto marcado, mesma área ou exploração. */
export function whyLabel(c: { id: string; text?: string; sourceId: string; sourceTitle?: string; category: string | null }, profile: Profile, topics: Topic[], explored: Set<string>): string | null {
  if (explored.has(c.id)) return "Para você descobrir";
  const similar = interestReason({ text: c.text, sourceTitle: c.sourceTitle }, profile);
  if (similar) return similar;
  if ((profile.sources.get(c.sourceId)?.weight ?? 0) >= 1) return "Do canal que você acompanha";
  const hay = normalize(c.text ?? "");
  const t = topics.find((x) => x.weight > 0 && matchesTopic(hay, x.topic));
  if (t) return `Assunto que você marcou: ${t.topic}`;
  const maxCat = Math.max(0, ...[...profile.categories.values()]);
  if (c.category && maxCat >= 1 && (profile.categories.get(c.category) ?? 0) >= maxCat * 0.6) return `Da área que você acompanha: ${c.category}`;
  return null;
}

const LEARN_DAYS = 60;

/** Interações dos últimos 60 dias com os dados do item e da fonte. Sem o que a pessoa fez, o Pulse não aprende nada. */
export async function loadSignals(db: SupabaseClient, userId: string, now = new Date()): Promise<Signal[]> {
  const since = new Date(now.getTime() - LEARN_DAYS * 86_400_000).toISOString();
  const { data, error } = await db
    .from("interactions")
    .select("liked, saved, progress_pct, opened_at, updated_at, items(id, kind, title, summary, source_id, published_at, duration_sec, sources(title, category))")
    .eq("user_id", userId)
    .gte("updated_at", since)
    .order("updated_at", { ascending: false })
    .limit(400)
    .overrideTypes<{ liked: -1 | 0 | 1; saved: boolean; progress_pct: number; opened_at: string | null; updated_at: string; items: { id: string; kind: Signal["kind"]; title: string; summary: string | null; source_id: string; published_at: string; duration_sec: number | null; sources: { title: string; category: string | null } | null } | null }[], { merge: false }>();
  if (error) return [];
  return (data ?? []).flatMap((r) =>
    r.items
      ? [{
          itemId: r.items.id, sourceId: r.items.source_id, sourceTitle: r.items.sources?.title ?? "", category: r.items.sources?.category ?? null,
          kind: r.items.kind, title: r.items.title, summary: r.items.summary, at: r.opened_at ?? r.updated_at, publishedAt: r.items.published_at, durationSec: r.items.duration_sec,
          opened: Boolean(r.opened_at), progressPct: r.progress_pct, liked: r.liked, saved: r.saved,
        }]
      : [],
  );
}

export async function loadProfile(db: SupabaseClient, userId: string): Promise<Profile> {
  try {
    return buildProfile(await loadSignals(db, userId));
  } catch {
    return EMPTY_PROFILE;
  }
}

/** Estado salvo dos pesos aprendidos. Sem a migração 0010 (coluna ausente) ou com dado estranho, devolve null e vale o padrão. */
async function loadLearned(db: SupabaseClient, userId: string) {
  try {
    const { data, error } = await db.from("profiles").select("learned").eq("id", userId).maybeSingle();
    if (error) return null;
    return parseLearned(data?.learned);
  } catch {
    return null;
  }
}

/** Perfil de interesse e pesos do dia: os pesos andam um passo curto por dia rumo ao que o comportamento indica. */
export async function loadLearning(db: SupabaseClient, userId: string, now = new Date()): Promise<{ profile: Profile; weights: Weights }> {
  try {
    const [signals, saved] = await Promise.all([loadSignals(db, userId, now), loadLearned(db, userId)]);
    const profile = buildProfile(signals, now);
    const { target } = learnWeights(signals);
    const today = weightsForToday(saved, target, now.toISOString().slice(0, 10));
    if (today.changed && profile.signals > 0) {
      // Guardar é opcional: se a coluna não existe, tudo continua funcionando com o cálculo do dia.
      void Promise.resolve(db.from("profiles").update({ learned: { weights: today.weights, day: today.day } }).eq("id", userId)).catch(() => undefined);
    }
    return { profile, weights: profile.signals > 0 ? today.weights : BASE_WEIGHTS };
  } catch {
    return { profile: EMPTY_PROFILE, weights: BASE_WEIGHTS };
  }
}

/** Fontes do catálogo, ainda não ligadas, que combinam com o que a pessoa assiste. */
export async function getSuggestions(db: SupabaseClient, userId: string, limit = 6): Promise<Suggestion[]> {
  const [profile, sources, dismissed] = await Promise.all([loadProfile(db, userId), getSources(db, userId), loadDismissed(db, userId)]);
  // Fontes que outras pessoas adicionaram à mão não são sugeridas, nem as que a pessoa dispensou.
  return suggestSources(profile, sources.filter((s) => !s.custom), { limit, dismissed });
}

/** Fontes que a pessoa marcou como "Não quero essa". Sem a migração 0012 (tabela ausente), nenhuma. */
export async function loadDismissed(db: SupabaseClient, userId: string): Promise<Set<string>> {
  const { data, error } = await db.from("dismissed_sources").select("source_id").eq("user_id", userId).overrideTypes<{ source_id: string }[], { merge: false }>();
  if (error) return new Set();
  return new Set((data ?? []).map((r) => r.source_id));
}

/** Respostas da pesquisa de preferências (null se a pessoa ainda não fez). */
export async function loadPrefs(db: SupabaseClient, userId: string): Promise<{ answers: Answers | null; onboarded: boolean | null }> {
  const { data, error } = await db.from("profiles").select("prefs, onboarded_at").eq("id", userId).maybeSingle();
  if (error) return { answers: null, onboarded: null }; // migração 0007 ainda não rodou: não trava o app
  return { answers: data?.prefs ? validateAnswers(data.prefs) : null, onboarded: Boolean(data?.onboarded_at) };
}

export async function getBriefing(db: SupabaseClient, userId: string) {
  const [feed, { answers }] = await Promise.all([getRankedFeed(db, userId), loadPrefs(db, userId)]);
  return { briefing: pickBriefing(feed, briefingMix(answers)), feed };
}

export async function getLibrary(db: SupabaseClient, userId: string): Promise<{ saved: FeedEntry[]; history: FeedEntry[] }> {
  const { data } = await db
    .from("interactions")
    .select("saved, liked, progress_pct, opened_at, items(" + COLUMNS + ")")
    .eq("user_id", userId)
    .or("saved.eq.true,opened_at.not.is.null")
    .order("updated_at", { ascending: false })
    .limit(100)
    .overrideTypes<{ saved: boolean; liked: -1 | 0 | 1; progress_pct: number; opened_at: string | null; items: Row | null }[], { merge: false }>();

  const entries = (data ?? []).flatMap((r) => (r.items ? [{ r, e: toEntry(r.items, { liked: r.liked, saved: r.saved, progressPct: r.progress_pct }) }] : []));
  return {
    saved: entries.filter((x) => x.r.saved).map((x) => x.e),
    history: entries.filter((x) => x.r.opened_at).map((x) => x.e),
  };
}

export interface SourceEntry {
  id: string;
  kind: "news" | "video" | "podcast" | "community";
  title: string;
  feedUrl: string;
  category: string | null;
  lang: "pt" | "en" | null;
  lastError: string | null;
  mine: boolean;
  custom: boolean;
  subscribed: boolean;
}

/** Catálogo público + as fontes que a pessoa adicionou, com o estado de cada uma para ela. */
export async function getSources(db: SupabaseClient, userId: string): Promise<SourceEntry[]> {
  const { data: all } = await db.from("sources").select("id, kind, title, feed_url, category, lang, last_error, created_by").order("title");
  const { data: subs } = await db.from("user_sources").select("source_id").eq("user_id", userId);
  const mine = new Set((subs ?? []).map((s) => s.source_id as string));
  return (all ?? [])
    // Fontes que outras pessoas adicionaram à mão não entram no catálogo de quem não as assina.
    .filter((s) => s.created_by == null || s.created_by === userId || mine.has(s.id as string))
    .map((s) => ({
      id: s.id as string,
      kind: s.kind as SourceEntry["kind"],
      title: s.title as string,
      feedUrl: s.feed_url as string,
      category: (s.category as string | null) ?? null,
      lang: (s.lang as SourceEntry["lang"]) ?? null,
      lastError: (s.last_error as string | null) ?? null,
      mine: s.created_by === userId,
      custom: s.created_by != null,
      subscribed: mine.has(s.id as string),
    }));
}

/** Intercala listas (uma por fonte, cada uma já na ordem certa): 1º de cada fonte, depois o 2º de cada, até `total`. */
export function interleave<T>(lists: T[][], total: number): T[] {
  const out: T[] = [];
  for (let i = 0; out.length < total && lists.some((l) => i < l.length); i++) {
    for (const l of lists) if (i < l.length && out.length < total) out.push(l[i]);
  }
  return out;
}

/** "Em alta agora": o que está sendo comentado, para todo mundo. Sem filtro de nicho nem de idioma. */
export async function getTrending(db: SupabaseClient, now = new Date()): Promise<FeedEntry[]> {
  const { data: srcs } = await db.from("sources").select("id").eq("category", TRENDING_CATEGORY);
  const ids = (srcs ?? []).map((s) => s.id as string);
  if (ids.length === 0) return [];
  const since = new Date(now.getTime() - TRENDING_HOURS * 3_600_000).toISOString();
  const { data } = await db
    .from("items")
    .select(COLUMNS)
    .in("source_id", ids)
    .gte("published_at", since)
    .order("published_at", { ascending: false })
    .limit(150)
    .overrideTypes<Row[], { merge: false }>();
  const by = new Map<string, Row[]>();
  for (const r of data ?? []) by.set(r.source_id, [...(by.get(r.source_id) ?? []), r]);
  return interleave([...by.values()], TRENDING_TOTAL).map((r) => toEntry(r));
}

/** Ids das fontes "Em alta" (para atualizá-las ao abrir a Comunidade). */
export async function trendingSourceIds(db: SupabaseClient): Promise<string[]> {
  const { data } = await db.from("sources").select("id").eq("category", TRENDING_CATEGORY);
  return (data ?? []).map((s) => s.id as string);
}

export interface CommunityEntry extends FeedEntry {
  score: number | null;
  metric: string | null;
  /** 0 a 1: calor dentro da própria fonte (alimenta a barra). */
  heat: number;
}

export type CommunityLang = "pt" | "en" | "all";
export type CommunityOrder = "comentados" | "recentes";

/** Lê itens de comunidade com a coluna `score`; se a migração 0009 ainda não rodou, lê sem ela. */
async function communityRows(db: SupabaseClient, ids: string[], since: string, limit: number): Promise<(Row & { score?: number | null })[]> {
  const run = (cols: string) =>
    db.from("items").select(cols).in("source_id", ids).eq("kind", "community").gte("published_at", since).order("published_at", { ascending: false }).limit(limit)
      .overrideTypes<(Row & { score?: number | null })[], { merge: false }>();
  const first = await run(COLUMNS + ", score");
  if (!first.error) return first.data ?? [];
  const second = await run(COLUMNS);
  return second.data ?? [];
}

/**
 * Aba Comunidade: o ranking "Mais comentados agora" (top 10, últimas 36 h, fontes Em alta + as que a pessoa assina)
 * e a lista de conversas das fontes dela, por "mais comentados" ou "mais recentes".
 */
async function communityCore(db: SupabaseClient, userId: string, now: Date) {
  const [{ data: subs }, { data: hot }] = await Promise.all([
    db.from("user_sources").select("source_id").eq("user_id", userId),
    db.from("sources").select("id").eq("category", TRENDING_CATEGORY),
  ]);
  const ids = [...new Set([...(subs ?? []).map((s) => s.source_id as string), ...(hot ?? []).map((s) => s.id as string)])];
  if (ids.length === 0) return null;

  const rows = await communityRows(db, ids, new Date(now.getTime() - 10 * 86_400_000).toISOString(), 300);
  const states = await loadStates(db, userId);
  const topWindow = now.getTime() - TRENDING_HOURS * 3_600_000;
  // Fonte sem idioma definido (ex.: adicionada à mão) aparece em qualquer filtro.
  const ok = (r: Row, lang: CommunityLang) => lang === "all" || !r.sources?.lang || r.sources.lang === lang;

  const scored = rows.filter((r) => r.score != null && r.score > 0 && new Date(r.published_at).getTime() >= topWindow);
  const heat = heatMap(scored.map((r) => ({ id: r.id, sourceId: r.source_id, score: r.score ?? null, publishedAt: new Date(r.published_at).toISOString(), lang: r.sources?.lang ?? null })));
  const make = (r: Row & { score?: number | null }): CommunityEntry => ({
    ...toEntry(r, states.get(r.id)),
    score: r.score ?? null,
    // YouTube em alta guarda "X comentários · Y visualizações" no fim do resumo (a coluna score só tem um número).
    metric: /youtube/i.test(r.sources?.title ?? "") && r.summary?.includes(" · ") ? r.summary.split(" · ").slice(1).join(" · ") : metricLabel(r.sources?.title ?? "", r.score),
    heat: heat.get(r.id) ?? 0,
  });
  const topFor = (lang: CommunityLang) => topCommented(
    // YouTube mede visualização/comentário de vídeos, que não se compara com buscas ou posts: fica fora do Top 10 (aparece na lista).
    scored.filter((r) => ok(r, lang) && !/youtube/i.test(r.sources?.title ?? "")).map((r) => ({ r, id: r.id, sourceId: r.source_id, score: r.score ?? null, publishedAt: new Date(r.published_at).toISOString(), lang: r.sources?.lang ?? null })),
    heat,
  ).map((x) => x.r);
  return { rows, ok, make, topFor, hasScores: rows.some((r) => r.score != null) };
}

export async function getCommunity(
  db: SupabaseClient,
  userId: string,
  opts: { lang?: CommunityLang; order?: CommunityOrder; now?: Date } = {},
): Promise<{ top: CommunityEntry[]; list: CommunityEntry[]; hasScores: boolean }> {
  const { lang = "pt", order = "comentados", now = new Date() } = opts;
  const core = await communityCore(db, userId, now);
  if (!core) return { top: [], list: [], hasScores: false };
  const topRows = core.topFor(lang);
  const topIds = new Set(topRows.map((r) => r.id));
  const rest = core.rows.filter((r) => core.ok(r, lang) && !topIds.has(r.id)).map(core.make);
  const list = order === "recentes"
    ? rest.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
    : rest.sort((a, b) => b.heat - a.heat || b.publishedAt.localeCompare(a.publishedAt));
  return { top: topRows.map(core.make), list, hasScores: core.hasScores };
}

/** Comunidade para a tela trocar idioma/ordem/área no navegador: um top por idioma e a lista inteira (com o idioma da fonte), sem ordenar. */
export type CommunityRow = CommunityEntry & { srcLang: string | null };
export async function getCommunityAll(db: SupabaseClient, userId: string, now = new Date()): Promise<{ tops: Record<CommunityLang, CommunityEntry[]>; list: CommunityRow[]; hasScores: boolean }> {
  const core = await communityCore(db, userId, now);
  if (!core) return { tops: { pt: [], en: [], all: [] }, list: [], hasScores: false };
  const tops = { pt: core.topFor("pt").map(core.make), en: core.topFor("en").map(core.make), all: core.topFor("all").map(core.make) };
  const srcLang = new Map(core.rows.map((r) => [r.id, r.sources?.lang ?? null]));
  return { tops, list: core.rows.map((r) => ({ ...core.make(r), srcLang: srcLang.get(r.id) ?? null })), hasScores: core.hasScores };
}


/** Fila "Ver depois" em ordem de entrada. Sem a migração 0011 (coluna ausente), devolve fila vazia. */
export async function getQueue(db: SupabaseClient, userId: string): Promise<FeedEntry[]> {
  const { data, error } = await db
    .from("interactions")
    .select("liked, saved, progress_pct, queued_at, items(" + COLUMNS + ")")
    .eq("user_id", userId)
    .not("queued_at", "is", null)
    .order("queued_at", { ascending: true })
    .limit(100)
    .overrideTypes<{ saved: boolean; liked: -1 | 0 | 1; progress_pct: number; queued_at: string; items: Row | null }[], { merge: false }>();
  if (error) return [];
  return (data ?? []).flatMap((r) => (r.items ? [toEntry(r.items, { liked: r.liked, saved: r.saved, progressPct: r.progress_pct })] : []));
}
