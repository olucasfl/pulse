import type { CommunityEntry } from "@/lib/data";
import { ago } from "./item-card";
import { ItemActions } from "./item-actions";
import { PlayButton } from "./play-button";

/** Conversa em alta: só texto (sem capa, para não parecer vídeo), com a medida e a barra de calor. */
export function CommunityCard({ item, rank, delay = 0 }: { item: CommunityEntry; rank?: number; delay?: number }) {
  const heat = Math.round(item.heat * 100);
  // Resumo que só repete a medida ("392 posts com essa hashtag...") não acrescenta nada ao cartão.
  const summary = item.summary && !/^\d[\d.]*\s/.test(item.summary) && !(item.metric && item.summary.includes(item.metric)) ? item.summary : null;
  return (
    <article className="ccard rise h-full" style={{ "--d": delay } as React.CSSProperties}>
      <div className="flex items-center gap-2.5">
        {rank != null && <span className="font-mono text-sm font-semibold tabular-nums text-ac2" aria-label={`Posição ${rank}`}>{String(rank).padStart(2, "0")}</span>}
        <span className="tag k-community">Conversa</span>
        <p className="min-w-0 truncate text-xs text-mu">{item.sourceTitle} · {ago(item.publishedAt)}</p>
      </div>
      <PlayButton item={item} className="group mt-3 block">
        <h3 className="line-clamp-3 break-words text-xl font-semibold leading-snug tracking-tight md:text-[1.35rem]">{item.title}</h3>
        {summary && <p className="mt-2 line-clamp-2 text-sm text-mu">{summary}</p>}
        <span className="sr-only">Abrir em outra aba</span>
      </PlayButton>
      {item.metric && (
        <div className="mt-4">
          <p className="font-mono text-xs text-tx">{item.metric}</p>
          {heat > 0 && (
            <div className="heat" role="img" aria-label={`Calor ${heat} de 100 dentro da própria fonte`}>
              <span className="heat-fill" style={{ width: `${Math.max(6, heat)}%`, "--d": delay } as React.CSSProperties} />
            </div>
          )}
        </div>
      )}
      <ItemActions id={item.id} liked={item.liked} saved={item.saved} url={item.url} />
    </article>
  );
}
