import type { ItemKind } from "./types";

/**
 * Endereços de comunidade que o usuário digita de forma curta viram o feed público correspondente.
 * Retorna null quando não é um desses formatos (aí o resolvedor trata como site ou feed comum).
 */
export function communityFeedFor(input: string): { feedUrl: string; kind: "community" } | null {
  const raw = input.trim();

  // Reddit: "r/brasil", "/r/brasil", "reddit.com/r/brasil/..." ou o próprio .rss
  const reddit = /^(?:https?:\/\/(?:www\.|old\.)?reddit\.com)?\/?r\/([A-Za-z0-9_]{2,21})(?:\/|$|\?)/.exec(raw);
  if (reddit && !/\.rss/.test(raw)) return { feedUrl: `https://www.reddit.com/r/${reddit[1]}/top/.rss?t=day`, kind: "community" };

  // Bluesky: "@fulano.bsky.social" ou bsky.app/profile/<handle>
  const bsky = /^(?:https?:\/\/bsky\.app\/profile\/|@)([A-Za-z0-9][A-Za-z0-9.-]*\.[A-Za-z]{2,})\/?$/.exec(raw);
  if (bsky && (raw.includes("bsky.app") || bsky[1].endsWith(".bsky.social"))) return { feedUrl: `https://bsky.app/profile/${bsky[1]}/rss`, kind: "community" };

  // Mastodon: "@usuario@instancia.social" ou "#tag@instancia.social"
  const masto = /^@([A-Za-z0-9_]+)@([A-Za-z0-9.-]+\.[A-Za-z]{2,})$/.exec(raw);
  if (masto) return { feedUrl: `https://${masto[2]}/@${masto[1]}.rss`, kind: "community" };
  const tag = /^#([\p{L}\p{N}_]+)@([A-Za-z0-9.-]+\.[A-Za-z]{2,})$/u.exec(raw);
  if (tag) return { feedUrl: `https://${tag[2]}/tags/${tag[1]}.rss`, kind: "community" };

  return null;
}

const COMMUNITY_HOSTS = /(^|\.)(reddit\.com|bsky\.app|hnrss\.org|news\.ycombinator\.com|lobste\.rs|dev\.to|tabnews\.com\.br|producthunt\.com|slashdot\.org)$/;

/** Decide o tipo da fonte: escolha do usuário > endereço conhecido de comunidade > o que o feed indica. */
export function inferKind(feedUrl: string, detected: ItemKind, chosen?: string): ItemKind {
  if (chosen === "news" || chosen === "video" || chosen === "podcast" || chosen === "community") return chosen;
  if (detected === "video" || detected === "podcast") return detected;
  try {
    const u = new URL(feedUrl);
    if (COMMUNITY_HOSTS.test(u.hostname)) return "community";
    if (/\/tags\/[^/]+\.rss$|\/@[^/]+\.rss$/.test(u.pathname)) return "community"; // Mastodon
    if (/^\/feeds\/c\//.test(u.pathname)) return "community"; // Lemmy
    if (u.hostname === "trends.google.com") return "community";
  } catch {
    /* endereço inválido: cai no padrão */
  }
  return detected;
}

/** Posts do Reddit trazem "submitted by /u/x [link] [comments]" no resumo: tira isso. */
export function cleanCommunitySummary(summary: string | null): string | null {
  if (!summary) return null;
  const s = summary.replace(/submitted by\s+\/?u\/\S+/i, "").replace(/\[(link|comments)\]/gi, "").replace(/\s{2,}/g, " ").trim();
  return s || null;
}
