import type { FeedEntry } from "@/lib/types";
import { Cover } from "./cover";
import { ExpandableTitle } from "./expandable-title";
import { ItemActions } from "./item-actions";
import { ago, dur } from "./item-card";
import { PlayButton } from "./play-button";

const KIND_LABEL = { news: "Notícia", video: "Vídeo", podcast: "Podcast", community: "Conversa" } as const;
const isMedia = (i: FeedEntry) => i.kind === "video" || i.kind === "podcast";

const Play = () => (
  <span className="playdisc" aria-hidden><svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z" /></svg></span>
);

/** Formato 1 · Tile: capa 16:9 com título embaixo. É o cartão de prateleira. */
export function Tile({ item, className = "", priority = false, actions = true }: { item: FeedEntry; className?: string; priority?: boolean; actions?: boolean }) {
  const d = dur(item.durationSec);
  return (
    <article className={`tile ${className}`}>
      <PlayButton item={item} className="cover group block w-full text-left">
        <Cover item={item} priority={priority} />
        <span className="veil" aria-hidden />
        <span className={`tag k-${item.kind} absolute left-3 top-3`}>{KIND_LABEL[item.kind]}</span>
        {d && <span className="glass-2 absolute bottom-3 right-3 rounded-full px-2.5 py-1 font-mono text-[11px] text-tx">{d}</span>}
        {isMedia(item) && <Play />}
        {item.progressPct > 0 && item.progressPct < 100 && <span className="bar" aria-hidden><i style={{ width: `${item.progressPct}%` }} /></span>}
        <span className="sr-only">Abrir {item.title}</span>
      </PlayButton>
      <ExpandableTitle text={item.title} clamp="line-clamp-2" className="mt-3 text-[1.02rem]" />
      <p className="mt-0.5 truncate text-xs text-mu">{item.sourceTitle} · {ago(item.publishedAt)}</p>
      {item.why && <p className="mt-1 truncate text-xs font-medium text-tx/70">{item.why}</p>}
      {actions && <ItemActions compact id={item.id} liked={item.liked} saved={item.saved} url={item.url} />}
    </article>
  );
}

/** Formato 2 · Feature: capa grande com o texto por cima. Para matéria principal e destaques. */
export function Feature({ item, className = "", tall = false, priority = false }: { item: FeedEntry; className?: string; tall?: boolean; priority?: boolean }) {
  const d = dur(item.durationSec);
  return (
    <article className={`feature group ${className}`}>
      <div className="bg"><Cover item={item} priority={priority} /></div>
      <div className="shade" aria-hidden />
      <PlayButton item={item} className={`relative flex w-full flex-col justify-end gap-3 p-5 text-left md:p-7 ${tall ? "min-h-[26rem] md:min-h-[32rem]" : "min-h-[16rem] md:min-h-[20rem]"}`}>
        <span className="flex items-center gap-2"><span className={`tag k-${item.kind}`}>{KIND_LABEL[item.kind]}</span>{d && <span className="font-mono text-[11px] text-white/80">{d}</span>}</span>
        <span className={`block text-balance font-bold leading-[1.05] tracking-tight ${tall ? "text-3xl md:text-5xl" : "text-2xl md:text-3xl"} line-clamp-4`}>{item.title}</span>
        {item.summary && tall && <span className="line-clamp-2 max-w-2xl text-white/80 md:text-lg">{item.summary}</span>}
        <span className="text-sm text-white/75">{item.sourceTitle} · {ago(item.publishedAt)}</span>
        {isMedia(item) && <Play />}
      </PlayButton>
    </article>
  );
}

/** Formato 3 · Compact: miniatura pequena ao lado do texto. Para listas laterais. */
export function Compact({ item, className = "" }: { item: FeedEntry; className?: string }) {
  return (
    <article className={`compact ${className}`}>
      <PlayButton item={item} className="thumb2 block">
        <Cover item={item} />
        <span className="sr-only">Abrir {item.title}</span>
      </PlayButton>
      <div className="min-w-0">
        <p className="line-clamp-3 text-sm font-semibold leading-snug tracking-tight">{item.title}</p>
        <p className="mt-1 truncate text-xs text-mu">{item.sourceTitle} · {ago(item.publishedAt)}</p>
      </div>
    </article>
  );
}

/** Formato 4 · Linha: número, título e ações. Para rankings e listas longas. */
export function RowItem({ item, n }: { item: FeedEntry; n?: number }) {
  return (
    <article className="rowitem">
      <span className="w-7 font-mono text-sm font-semibold tabular-nums text-mu" aria-hidden>{n != null ? String(n).padStart(2, "0") : <span className={`tag k-${item.kind} !px-1.5`} />}</span>
      <PlayButton item={item} className="min-w-0 text-left">
        <span className="block truncate font-semibold tracking-tight">{item.title}</span>
        <span className="block truncate text-xs text-mu">{item.sourceTitle} · {ago(item.publishedAt)}</span>
      </PlayButton>
      <ItemActions compact id={item.id} liked={item.liked} saved={item.saved} url={item.url} className="!mt-0" />
    </article>
  );
}
