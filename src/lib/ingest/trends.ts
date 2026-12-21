import { blockedByTestMode } from "./fetch";
import type { FeedItem, ParsedFeed } from "./types";

const UA = "PulseBot/0.1 (+https://github.com/olucasfl/pulse)";

/** Fontes "trend:" não são RSS: são APIs públicas (sem chave) de assuntos em alta, lidas por estes adaptadores. */
export const TREND_URLS = {
  wikipediaPt: "trend:wikipedia-pt",
  bluesky: "trend:bluesky",
  mastodon: "trend:mastodon",
} as const;

export const isTrendUrl = (u: string) => u.startsWith("trend:");

async function getJson(url: string, timeoutMs: number): Promise<unknown> {
  if (blockedByTestMode(url)) throw new Error("rede externa desligada (modo de teste)");
  const res = await fetch(url, { headers: { "user-agent": UA, accept: "application/json" }, signal: AbortSignal.timeout(timeoutMs), redirect: "follow" });
  if (!res.ok) throw new Error(`HTTP ${res.status} em ${new URL(url).host}`);
  return res.json();
}

const asArr = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? (v.filter((x) => x && typeof x === "object") as Record<string, unknown>[]) : []);
const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const stripTags = (s: string) => s.replace(/<[^>]*>/g, "").replace(/&amp;/g, "&").replace(/&#0?39;/g, "'").replace(/&quot;/g, '"').trim();
const fmt = (n: number) => n.toLocaleString("pt-BR");

/** A ordem do ranking vira a ordem de data (1º = mais novo), assim a lista ordenada por data respeita o ranking. */
const stamp = (now: Date, rank: number) => new Date(now.getTime() - rank * 1000).toISOString();

export function parseWikipediaMostRead(json: unknown, now = new Date(), dayKey = now.toISOString().slice(0, 10)): FeedItem[] {
  const mostread = (json as { mostread?: { articles?: unknown } } | null)?.mostread;
  const skip = /^(Wikipédia:|Especial:|Ajuda:|Portal:|Página_principal|Main_Page)/i;
  const out: FeedItem[] = [];
  for (const a of asArr(mostread?.articles)) {
    const key = str(a.title);
    if (!key || skip.test(key)) continue;
    const title = stripTags(str(a.displaytitle) ?? key.replace(/_/g, " "));
    const views = num(a.views);
    const urls = a.content_urls as { desktop?: { page?: unknown } } | undefined;
    const url = str(urls?.desktop?.page) ?? `https://pt.wikipedia.org/wiki/${encodeURIComponent(key)}`;
    const thumb = (a.thumbnail as { source?: unknown } | undefined)?.source;
    const extract = str(a.extract);
    out.push({
      guid: `wikipt:${dayKey}:${key}`,
      title,
      url,
      summary: [views ? `${fmt(views)} leituras ontem na Wikipédia.` : null, extract].filter(Boolean).join(" ") || null,
      imageUrl: str(thumb),
      mediaUrl: null,
      embedId: null,
      durationSec: null,
      publishedAt: stamp(now, out.length),
    });
    if (out.length >= 12) break;
  }
  return out;
}

/** Aceita os dois formatos já usados pelo Bluesky: { trends: [...] } e { topics: [...] }. */
export function parseBlueskyTrends(json: unknown, now = new Date(), dayKey = now.toISOString().slice(0, 10)): FeedItem[] {
  const j = (json ?? {}) as { trends?: unknown; topics?: unknown };
  const out: FeedItem[] = [];
  for (const t of [...asArr(j.trends), ...asArr(j.topics)]) {
    const title = str(t.displayName) ?? str(t.topic);
    if (!title) continue;
    const link = str(t.link);
    const url = link ? (link.startsWith("http") ? link : `https://bsky.app${link}`) : `https://bsky.app/search?q=${encodeURIComponent(title)}`;
    const posts = num(t.postCount);
    out.push({
      guid: `bsky:${dayKey}:${title.toLowerCase()}`,
      title,
      url,
      summary: posts ? `${fmt(posts)} posts no Bluesky.` : "Em alta no Bluesky agora.",
      imageUrl: null,
      mediaUrl: null,
      embedId: null,
      durationSec: null,
      publishedAt: stamp(now, out.length),
    });
    if (out.length >= 12) break;
  }
  return out;
}

export function parseMastodonTrends(json: unknown, now = new Date(), dayKey = now.toISOString().slice(0, 10)): FeedItem[] {
  const out: FeedItem[] = [];
  for (const t of asArr(json)) {
    const name = str(t.name);
    const url = str(t.url);
    if (!name || !url) continue;
    const day = asArr(t.history)[0];
    const uses = day ? Number(day.uses) : NaN;
    const people = day ? Number(day.accounts) : NaN;
    out.push({
      guid: `masto:${dayKey}:${name.toLowerCase()}`,
      title: `#${name}`,
      url,
      summary: Number.isFinite(uses) && Number.isFinite(people) ? `${fmt(people)} pessoas fizeram ${fmt(uses)} posts com essa hashtag hoje no Mastodon.` : "Hashtag em alta no Mastodon.",
      imageUrl: null,
      mediaUrl: null,
      embedId: null,
      durationSec: null,
      publishedAt: stamp(now, out.length),
    });
    if (out.length >= 10) break;
  }
  return out;
}

export async function fetchTrendFeed(feedUrl: string, timeoutMs = 10_000): Promise<ParsedFeed> {
  const now = new Date();
  if (feedUrl === TREND_URLS.wikipediaPt) {
    // O ranking do dia só sai depois que o dia acaba: pegamos o de ontem (e o de anteontem se ainda não saiu).
    for (const back of [1, 2]) {
      const d = new Date(now.getTime() - back * 86_400_000);
      const p = `${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, "0")}/${String(d.getUTCDate()).padStart(2, "0")}`;
      try {
        const items = parseWikipediaMostRead(await getJson(`https://pt.wikipedia.org/api/rest_v1/feed/featured/${p}`, timeoutMs), now);
        if (items.length) return { title: "Wikipédia (mais lidos)", siteUrl: "https://pt.wikipedia.org", kind: "community", items };
      } catch (e) {
        if (back === 2) throw e;
      }
    }
    throw new Error("Wikipédia sem ranking de leitura");
  }
  if (feedUrl === TREND_URLS.bluesky) {
    const json = await getJson("https://public.api.bsky.app/xrpc/app.bsky.unspecced.getTrendingTopics?limit=14", timeoutMs);
    return { title: "Em alta no Bluesky", siteUrl: "https://bsky.app", kind: "community", items: parseBlueskyTrends(json, now) };
  }
  if (feedUrl === TREND_URLS.mastodon) {
    const json = await getJson("https://mastodon.social/api/v1/trends/tags?limit=12", timeoutMs);
    return { title: "Em alta no Mastodon", siteUrl: "https://mastodon.social", kind: "community", items: parseMastodonTrends(json, now) };
  }
  throw new Error(`Fonte em alta desconhecida: ${feedUrl}`);
}
