import { assertPublicHttpUrl, fetchText } from "./fetch";
import { parseFeed } from "./rss";
import type { ParsedFeed } from "./types";
import { communityFeedFor } from "./community";

const YT_FEED = "https://www.youtube.com/feeds/videos.xml?channel_id=";
const CHANNEL_ID = /^UC[\w-]{22}$/;

export interface ResolvedSource {
  feedUrl: string;
  feed: ParsedFeed;
}

/** Descobre o ID do canal a partir de /channel/UC..., /@handle ou do próprio ID. */
export async function resolveYoutubeChannelId(input: string): Promise<string | null> {
  const raw = input.trim();
  if (CHANNEL_ID.test(raw)) return raw;
  let url: URL;
  try {
    url = new URL(raw.startsWith("@") ? `https://www.youtube.com/${raw}` : raw);
  } catch {
    return null;
  }
  if (!/(^|\.)youtube\.com$/.test(url.hostname)) return null;
  const direct = url.pathname.match(/\/channel\/(UC[\w-]{22})/);
  if (direct) return direct[1];
  const html = await fetchText(url.toString());
  const m =
    html.match(/<link rel="canonical" href="https:\/\/www\.youtube\.com\/channel\/(UC[\w-]{22})"/) ??
    html.match(/"channelId":"(UC[\w-]{22})"/) ??
    html.match(/"externalId":"(UC[\w-]{22})"/);
  return m ? m[1] : null;
}

function discoverFeedLink(html: string, base: string): string | null {
  const re = /<link[^>]+type=["']application\/(?:rss|atom)\+xml["'][^>]*>/gi;
  for (const tag of html.match(re) ?? []) {
    const href = tag.match(/href=["']([^"']+)["']/i)?.[1];
    if (href) return new URL(href, base).toString();
  }
  return null;
}

/** Aceita canal do YouTube (URL, @handle ou ID), feed RSS/Atom ou página de site com feed. */
export async function resolveSource(input: string): Promise<ResolvedSource> {
  const raw = input.trim();
  if (!raw) throw new Error("Cole um endereço");

  const community = communityFeedFor(raw);
  if (community) return { feedUrl: community.feedUrl, feed: parseFeed(await fetchText(community.feedUrl)) };

  const looksYoutube = CHANNEL_ID.test(raw) || raw.startsWith("@") || /youtube\.com|youtu\.be/.test(raw);
  if (looksYoutube) {
    const id = await resolveYoutubeChannelId(raw);
    if (!id) throw new Error("Não consegui achar o canal. Cole o endereço do canal ou o ID que começa com UC.");
    const feedUrl = YT_FEED + id;
    return { feedUrl, feed: parseFeed(await fetchText(feedUrl)) };
  }

  const url = assertPublicHttpUrl(raw);
  const body = await fetchText(url.toString());
  try {
    return { feedUrl: url.toString(), feed: parseFeed(body) };
  } catch {
    const found = discoverFeedLink(body, url.toString());
    if (!found) throw new Error("Não encontrei um feed RSS nesse endereço");
    assertPublicHttpUrl(found);
    return { feedUrl: found, feed: parseFeed(await fetchText(found)) };
  }
}
