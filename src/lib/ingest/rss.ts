import { XMLParser } from "fast-xml-parser";
import type { FeedItem, ItemKind, ParsedFeed } from "./types";

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  textNodeName: "#text",
  processEntities: true,
});

type Node = Record<string, unknown>;

const asArray = <T>(v: T | T[] | undefined): T[] => (v === undefined ? [] : Array.isArray(v) ? v : [v]);

function text(v: unknown): string {
  if (v == null) return "";
  if (typeof v === "string" || typeof v === "number") return String(v).trim();
  if (typeof v === "object" && "#text" in (v as Node)) return String((v as Node)["#text"]).trim();
  return "";
}

export function stripHtml(html: string, max = 360): string {
  const plain = html
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
  return plain.length > max ? plain.slice(0, max - 1).trimEnd() + "…" : plain;
}

/** "01:02:03", "12:34" ou "754" -> segundos. */
export function parseDuration(v: unknown): number | null {
  const s = text(v);
  if (!s) return null;
  if (/^\d+$/.test(s)) return Number(s);
  const parts = s.split(":").map(Number);
  if (parts.some(Number.isNaN) || parts.length > 3) return null;
  return parts.reduce((acc, n) => acc * 60 + n, 0);
}

function toIso(v: unknown): string {
  const d = new Date(text(v));
  return Number.isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
}

function atomLink(link: unknown): string {
  const links = asArray(link as Node | Node[]);
  const alt = links.find((l) => !l["@_rel"] || l["@_rel"] === "alternate") ?? links[0];
  return alt ? String(alt["@_href"] ?? text(alt)) : "";
}

function firstImage(node: Node): string | null {
  const thumb = asArray(node["media:thumbnail"] as Node | Node[])[0];
  if (thumb?.["@_url"]) return String(thumb["@_url"]);
  const group = node["media:group"] as Node | undefined;
  const gThumb = group && asArray(group["media:thumbnail"] as Node | Node[])[0];
  if (gThumb?.["@_url"]) return String(gThumb["@_url"]);
  const content = asArray(node["media:content"] as Node | Node[]).find(
    (c) => String(c["@_medium"] ?? c["@_type"] ?? "").startsWith("image"),
  );
  if (content?.["@_url"]) return String(content["@_url"]);
  const enc = asArray(node.enclosure as Node | Node[]).find((e) => String(e["@_type"] ?? "").startsWith("image"));
  if (enc?.["@_url"]) return String(enc["@_url"]);
  const itunes = node["itunes:image"] as Node | undefined;
  if (itunes?.["@_href"]) return String(itunes["@_href"]);
  const html = text(node["content:encoded"]) || text(node.description);
  const m = html.match(/<img[^>]+src=["']([^"']+)["']/i);
  return m ? m[1] : null;
}

function audioEnclosure(node: Node): string | null {
  const enc = asArray(node.enclosure as Node | Node[]).find((e) => {
    const type = String(e["@_type"] ?? "");
    const url = String(e["@_url"] ?? "");
    return type.startsWith("audio") || /\.(mp3|m4a|aac|ogg)(\?|$)/i.test(url);
  });
  return enc?.["@_url"] ? String(enc["@_url"]) : null;
}

/** Interpreta RSS 2.0, Atom e o feed de canal do YouTube. */
export function parseFeed(xml: string): ParsedFeed {
  const doc = parser.parse(xml) as Node;
  const rss = doc.rss as Node | undefined;
  const atom = doc.feed as Node | undefined;

  if (rss) {
    const channel = rss.channel as Node;
    const items: FeedItem[] = asArray(channel.item as Node | Node[])
      .map((it) => {
        const url = text(it.link) || text(it.guid);
        const mediaUrl = audioEnclosure(it);
        return {
          guid: text(it.guid) || url,
          title: stripHtml(text(it.title), 200),
          url,
          summary: stripHtml(text(it["itunes:summary"]) || text(it.description) || text(it["content:encoded"])) || null,
          imageUrl: firstImage(it),
          mediaUrl,
          embedId: null,
          durationSec: parseDuration(it["itunes:duration"]),
          publishedAt: toIso(it.pubDate ?? it["dc:date"]),
        };
      })
      .filter((i) => i.guid && i.title && i.url);
    const podcasts = items.filter((i) => i.mediaUrl).length;
    const kind: ItemKind = items.length > 0 && podcasts / items.length > 0.5 ? "podcast" : "news";
    return { title: stripHtml(text(channel.title), 120), siteUrl: text(channel.link) || null, kind, items };
  }

  if (atom) {
    const entries = asArray(atom.entry as Node | Node[]);
    const isYoutube = entries.some((e) => e["yt:videoId"] !== undefined);
    const items: FeedItem[] = entries
      .map((e) => {
        const videoId = text(e["yt:videoId"]) || null;
        const group = e["media:group"] as Node | undefined;
        const url = videoId ? `https://www.youtube.com/watch?v=${videoId}` : atomLink(e.link);
        return {
          guid: text(e.id) || url,
          title: stripHtml(text(e.title), 200),
          url,
          summary: stripHtml(text(group?.["media:description"]) || text(e.summary) || text(e.content)) || null,
          imageUrl: firstImage(e),
          mediaUrl: null,
          embedId: videoId,
          durationSec: null,
          publishedAt: toIso(e.published ?? e.updated),
        };
      })
      .filter((i) => i.guid && i.title && i.url);
    return {
      title: stripHtml(text(atom.title), 120),
      siteUrl: atomLink(atom.link) || null,
      kind: isYoutube ? "video" : "news",
      items,
    };
  }

  throw new Error("Formato de feed não reconhecido");
}
