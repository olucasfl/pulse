import type { FeedEntry } from "@/lib/types";
import { Cover } from "./cover";
import { ItemActions } from "./item-actions";
import { PlayButton } from "./play-button";

const KIND_LABEL = { news: "Notícia", video: "Vídeo", podcast: "Podcast", community: "Conversa" } as const;

export function ago(iso: string): string {
  const h = Math.round((Date.now() - new Date(iso).getTime()) / 3_600_000);
  if (h < 1) return "agora há pouco";
  if (h < 24) return `há ${h} h`;
  return `há ${Math.round(h / 24)} d`;
}

export function dur(sec: number | null): string | null {
  if (!sec) return null;
  const m = Math.round(sec / 60);
  return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`;
}

export function ItemCard({ item, className = "" }: { item: FeedEntry; className?: string }) {
  const d = dur(item.durationSec);
  return (
    <article className={`card reveal ${className}`}>
      <PlayButton item={item} className="thumb group relative block aspect-video w-full overflow-hidden rounded-lg bg-bg2 text-left">
        <Cover item={item} />
        <span className={`tag k-${item.kind} absolute left-3 top-3`}>{KIND_LABEL[item.kind]}</span>
        {d && <span className="glass absolute bottom-3 right-3 rounded-full px-2.5 py-1 font-mono text-[10px] text-tx">{d}</span>}
        {(item.kind === "video" || item.kind === "podcast") && (
          <span className="absolute left-1/2 top-1/2 grid size-14 -translate-x-1/2 -translate-y-1/2 scale-75 place-items-center rounded-full bg-white text-black opacity-0 shadow-xl transition-[transform,opacity] duration-500 ease-[var(--e1)] group-hover:scale-100 group-hover:opacity-100 group-focus-visible:scale-100 group-focus-visible:opacity-100">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M8 5v14l11-7z" /></svg>
          </span>
        )}
        {item.progressPct > 0 && (
          <span className="absolute inset-x-0 bottom-0 h-1 bg-bg/60">
            <span className="block h-full bg-ac" style={{ width: `${item.progressPct}%` }} />
          </span>
        )}
        <span className="sr-only">Abrir {item.title}</span>
      </PlayButton>
      <h3 className="mt-4 line-clamp-2 text-lg leading-snug">{item.title}</h3>
      <p className="mt-0.5 text-xs text-mu">{item.sourceTitle} · {ago(item.publishedAt)}</p>
      {item.why && <p className="mt-1 text-xs font-medium text-tx/70">{item.why}</p>}
      {item.summary && <p className="mt-2 line-clamp-2 text-sm text-mu">{item.summary}</p>}
      <ItemActions id={item.id} liked={item.liked} saved={item.saved} url={item.url} />
    </article>
  );
}
