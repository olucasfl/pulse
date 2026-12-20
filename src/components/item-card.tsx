import type { FeedEntry } from "@/lib/types";
import { Cover } from "./cover";
import { ItemActions } from "./item-actions";
import { PlayButton } from "./play-button";

const KIND_LABEL = { news: "Notícia", video: "Vídeo", podcast: "Podcast" } as const;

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
      <PlayButton item={item} className="thumb group relative block aspect-video w-full overflow-hidden rounded-xl bg-bg2 text-left">
        <Cover item={item} />
        <span className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent opacity-0 transition-opacity group-hover:opacity-100" />
        <span className="absolute left-2 top-2 rounded-md bg-black/60 px-2 py-1 font-mono text-[11px] text-white backdrop-blur">{KIND_LABEL[item.kind]}</span>
        {d && <span className="absolute bottom-2 right-2 rounded-md bg-black/60 px-2 py-1 font-mono text-[11px] text-white backdrop-blur">{d}</span>}
        {item.kind !== "news" && (
          <span className="absolute left-1/2 top-1/2 grid size-12 -translate-x-1/2 -translate-y-1/2 scale-90 place-items-center rounded-full bg-white/90 text-black opacity-0 transition-all group-hover:scale-100 group-hover:opacity-100">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M8 5v14l11-7z" /></svg>
          </span>
        )}
        {item.progressPct > 0 && (
          <span className="absolute inset-x-0 bottom-0 h-1 bg-white/25">
            <span className="block h-full bg-ac2" style={{ width: `${item.progressPct}%` }} />
          </span>
        )}
        <span className="sr-only">Abrir {item.title}</span>
      </PlayButton>
      <h3 className="mt-3 line-clamp-2 font-semibold leading-snug tracking-tight">{item.title}</h3>
      <p className="mt-0.5 text-xs text-mu">{item.sourceTitle} · {ago(item.publishedAt)}</p>
      {item.summary && <p className="mt-2 line-clamp-2 text-sm text-mu">{item.summary}</p>}
      <ItemActions id={item.id} liked={item.liked} saved={item.saved} url={item.url} />
    </article>
  );
}
