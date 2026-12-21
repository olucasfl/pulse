export type ItemKind = "news" | "video" | "podcast" | "community";

export interface FeedItem {
  guid: string;
  title: string;
  url: string;
  summary: string | null;
  imageUrl: string | null;
  mediaUrl: string | null;
  embedId: string | null;
  durationSec: number | null;
  publishedAt: string;
}

export interface ParsedFeed {
  title: string;
  siteUrl: string | null;
  kind: ItemKind;
  items: FeedItem[];
}
