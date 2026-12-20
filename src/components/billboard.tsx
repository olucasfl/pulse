import type { FeedEntry } from "@/lib/types";
import { Cover } from "./cover";
import { dur } from "./item-card";
import { PlayButton } from "./play-button";

const KIND = { news: "Notícia", video: "Vídeo", podcast: "Podcast" } as const;

/** Destaque do dia: o primeiro item do briefing em tela larga. */
export function Billboard({ item, greeting, count }: { item: FeedEntry; greeting: string; count: number }) {
  const d = dur(item.durationSec);
  const cta = item.kind === "news" ? "Ler agora" : item.kind === "video" ? "Assistir" : "Ouvir";
  return (
    <section aria-label="Destaque do dia" className="relative isolate -mx-4 mt-0 overflow-hidden md:mx-0 md:mt-6 md:rounded-3xl">
      <div className="absolute inset-0 -z-10 [&_img]:scale-110 [&_img]:blur-[2px]"><Cover item={item} priority /></div>
      <div className="absolute inset-0 -z-10 bg-gradient-to-t from-bg via-bg/70 to-bg/10" />
      <div className="absolute inset-0 -z-10 bg-gradient-to-r from-bg/80 via-transparent to-transparent" />
      <div className="flex min-h-[26rem] max-w-2xl flex-col justify-end gap-3 px-5 pb-8 pt-24 md:min-h-[30rem] md:px-10 md:pb-10">
        <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-mu">
          <span className="gradient-text font-semibold">{greeting}</span> · seu briefing de hoje · {count} itens
        </p>
        <h1 className="text-balance text-3xl font-bold leading-[1.05] tracking-tight md:text-5xl">{item.title}</h1>
        <p className="text-sm text-mu">
          {KIND[item.kind]} · {item.sourceTitle}{d ? ` · ${d}` : ""}
        </p>
        {item.summary && <p className="line-clamp-2 max-w-xl text-mu md:text-lg">{item.summary}</p>}
        <div className="mt-2 flex flex-wrap gap-2">
          <PlayButton item={item} className="btn-primary">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M8 5v14l11-7z" /></svg>
            {cta}
          </PlayButton>
          <a href={item.url} target="_blank" rel="noopener noreferrer" className="btn-ghost">Abrir no original</a>
        </div>
      </div>
    </section>
  );
}
