import type { ItemKind } from "./ingest/types";

export interface FeedEntry {
  id: string;
  sourceId: string;
  sourceTitle: string;
  lang: "pt" | "en" | null;
  kind: ItemKind;
  title: string;
  url: string;
  summary: string | null;
  imageUrl: string | null;
  mediaUrl: string | null;
  embedId: string | null;
  durationSec: number | null;
  publishedAt: string;
  liked: -1 | 0 | 1;
  saved: boolean;
  progressPct: number;
  /** "Porque você assiste X", quando o item sobe por causa do que a pessoa assistiu. */
  why?: string | null;
}
