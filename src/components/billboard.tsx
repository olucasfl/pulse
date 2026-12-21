import type { FeedEntry } from "@/lib/types";
import { ExpandableTitle } from "./expandable-title";
import { Cover } from "./cover";
import { dur } from "./item-card";
import { PlayButton } from "./play-button";

const KIND = { news: "Notícia", video: "Vídeo", podcast: "Podcast", community: "Conversa" } as const;

/** Destaque do dia: imagem de ponta a ponta, título enorme por cima e o botão de ação à mão. */
export function Billboard({ item, greeting, count }: { item: FeedEntry; greeting: string; count: number }) {
  const d = dur(item.durationSec);
  const norm = (t: string) => t.toLowerCase().replace(/\W+/g, " ").trim();
  // Alguns feeds repetem o título como resumo: nesse caso o resumo só atrapalha.
  const summary = item.summary && !norm(item.summary).startsWith(norm(item.title).slice(0, 40)) ? item.summary : null;
  const cta = item.kind === "news" ? "Ler agora" : item.kind === "community" ? "Ver a conversa" : item.kind === "video" ? "Assistir" : "Ouvir";
  return (
    <section aria-label="Destaque do dia" data-title-root className="relative isolate mt-3 flex min-h-[24rem] items-end overflow-hidden rounded-[1.75rem] bg-[#0e0d0c] text-white md:min-h-[32rem] md:rounded-[2.25rem]">
      <div className="absolute inset-0 -z-20"><div className="hero-img size-full origin-center"><Cover item={item} priority /></div></div>
      <div aria-hidden className="absolute inset-0 -z-10 bg-[linear-gradient(to_top,rgba(8,7,6,.95)_8%,rgba(8,7,6,.55)_52%,rgba(8,7,6,.12))]" />
      <div className="grid max-w-3xl gap-4 p-6 md:gap-5 md:p-12">
        <p className="kicker rise !text-white/80"><b className="!text-white">{greeting}</b> · {count} {count === 1 ? "coisa separada" : "coisas separadas"} para você hoje</p>
        <div className="grid gap-1"><ExpandableTitle as="h1" text={item.title} clamp="line-clamp-4 md:line-clamp-3" hoverRoot="[data-title-root]" light className="rise text-balance break-words text-[clamp(1.75rem,5.2vw,3.5rem)] font-bold leading-[1.05] tracking-tight" style={{ "--d": 1 } as React.CSSProperties} /></div>
        {summary && <p className="rise line-clamp-2 max-w-xl text-base text-white/80 md:line-clamp-3 md:text-lg" style={{ "--d": 2 } as React.CSSProperties}>{summary}</p>}
        <p className="rise flex flex-wrap items-center gap-2 text-sm text-white/75" style={{ "--d": 2 } as React.CSSProperties}>
          <span className={`tag k-${item.kind}`}>{KIND[item.kind]}</span>
          <span>{item.sourceTitle}{d ? ` · ${d}` : ""}</span>
        </p>
        <div className="rise mt-1 flex flex-wrap gap-3" style={{ "--d": 3 } as React.CSSProperties}>
          <PlayButton item={item} className="btn-light">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M8 5v14l11-7z" /></svg>
            {cta}
          </PlayButton>
          <a href={item.url} target="_blank" rel="noopener noreferrer" className="btn-glass">Abrir no original</a>
        </div>
      </div>
    </section>
  );
}
