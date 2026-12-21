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
  /** Medida de "quanto estão falando": buscas, leituras, posts ou comentários, conforme a fonte. */
  score?: number | null;
}

export interface ParsedFeed {
  title: string;
  siteUrl: string | null;
  kind: ItemKind;
  items: FeedItem[];
  /** Ids de vídeos do YouTube que eram Shorts e foram deixados de fora. */
  shorts?: string[];
}
