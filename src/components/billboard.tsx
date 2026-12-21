import type { FeedEntry } from "@/lib/types";
import { Cover } from "./cover";
import { dur } from "./item-card";
import { PlayButton } from "./play-button";

const KIND = { news: "Notícia", video: "Vídeo", podcast: "Podcast", community: "Comunidade" } as const;

/** Destaque do dia, em página de jornal: manchete grande em serifa de um lado, imagem do outro. */
export function Billboard({ item, greeting, count }: { item: FeedEntry; greeting: string; count: number }) {
  const d = dur(item.durationSec);
  const cta = item.kind === "news" ? "Ler agora" : item.kind === "community" ? "Ver a conversa" : item.kind === "video" ? "Assistir" : "Ouvir";
  return (
    <section aria-label="Destaque do dia" className="rule mt-2 grid gap-6 pt-5 md:mt-6 md:grid-cols-[1.15fr_1fr] md:gap-10 md:pt-6">
      <div className="flex flex-col justify-center gap-4 md:order-1">
        <p className="kicker"><b>{greeting}</b> · seu briefing de hoje · {count} itens</p>
        <h1 className="text-balance text-4xl font-bold leading-[1.02] md:text-6xl">{item.title}</h1>
        {item.summary && <p className="line-clamp-3 max-w-xl text-lg text-mu">{item.summary}</p>}
        <p className="kicker">{KIND[item.kind]} · {item.sourceTitle}{d ? ` · ${d}` : ""}</p>
        <div className="mt-1 flex flex-wrap gap-2">
          <PlayButton item={item} className="btn-primary">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M8 5v14l11-7z" /></svg>
            {cta}
          </PlayButton>
          <a href={item.url} target="_blank" rel="noopener noreferrer" className="btn-ghost">Abrir no original</a>
        </div>
      </div>
      <div className="aspect-video overflow-hidden rounded-xl border md:aspect-[4/3] border-ln md:order-2"><Cover item={item} priority /></div>
    </section>
  );
}
