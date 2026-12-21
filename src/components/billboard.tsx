"use client";

import { useEffect, useState, type CSSProperties } from "react";
import type { FeedEntry } from "@/lib/types";
import { Cover } from "./cover";
import { dur } from "./item-card";
import { PlayButton } from "./play-button";

const KIND = { news: "Notícia", video: "Vídeo", podcast: "Podcast", community: "Conversa" } as const;
/** Tempo de cada destaque. Precisa bater com a duração de .hero-fill no CSS. */
export const HERO_SECONDS = 8;

const norm = (t: string) => t.toLowerCase().replace(/\W+/g, " ").trim();

function Slide({ item, active, index, greeting, count }: { item: FeedEntry; active: boolean; index: number; greeting: string; count: number }) {
  const d = dur(item.durationSec);
  // Alguns feeds repetem o título como resumo: nesse caso o resumo só atrapalha.
  const summary = item.summary && !norm(item.summary).startsWith(norm(item.title).slice(0, 40)) ? item.summary : null;
  const cta = item.kind === "news" ? "Ler agora" : item.kind === "community" ? "Ver a conversa" : item.kind === "video" ? "Assistir" : "Ouvir";
  return (
    <div className="hero-slide" data-active={active} inert={!active} aria-hidden={!active} role="group" aria-roledescription="destaque" aria-label={`${index + 1} de ${count}`}>
      <div className="absolute inset-0 -z-20"><div className="hero-img size-full origin-center"><Cover item={item} priority={index === 0} /></div></div>
      <div aria-hidden className="absolute inset-0 -z-10 bg-[linear-gradient(to_top,rgba(8,7,6,.95)_8%,rgba(8,7,6,.55)_52%,rgba(8,7,6,.12))]" />
      <div className="hero-text grid max-w-3xl gap-4 p-6 pb-24 md:gap-5 md:p-12 md:pb-24">
        <p className="kicker !text-white/80"><b className="!text-white">{greeting}</b> · {count} {count === 1 ? "coisa separada" : "coisas separadas"} para você hoje</p>
        {index === 0 ? (
          <h1 className="line-clamp-4 text-balance break-words text-[clamp(1.75rem,5.2vw,3.5rem)] font-bold leading-[1.05] tracking-tight md:line-clamp-3">{item.title}</h1>
        ) : (
          <p role="heading" aria-level={2} className="line-clamp-4 text-balance break-words text-[clamp(1.75rem,5.2vw,3.5rem)] font-bold leading-[1.05] tracking-tight md:line-clamp-3">{item.title}</p>
        )}
        {summary && <p className="line-clamp-2 max-w-xl text-base text-white/80 md:line-clamp-3 md:text-lg">{summary}</p>}
        <p className="flex flex-wrap items-center gap-2 text-sm text-white/75">
          <span className={`tag k-${item.kind}`}>{KIND[item.kind]}</span>
          <span>{item.sourceTitle}{d ? ` · ${d}` : ""}</span>
        </p>
        <div className="mt-1 flex flex-wrap gap-3">
          <PlayButton item={item} className="btn-light">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M8 5v14l11-7z" /></svg>
            {cta}
          </PlayButton>
          <a href={item.url} target="_blank" rel="noopener noreferrer" className="btn-glass">Abrir no original</a>
        </div>
      </div>
    </div>
  );
}

const Icon = ({ d }: { d: string }) => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>
);

/** Destaque do dia: gira entre os itens do briefing, pausa com mouse/foco/botão e não gira sozinho com movimento reduzido. */
export function Billboard({ items, greeting }: { items: FeedEntry[]; greeting: string }) {
  const count = items.length;
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false); // botão
  const [hold, setHold] = useState(false); // mouse ou foco em cima
  const [reduced, setReduced] = useState(true); // começa sem girar até saber
  useEffect(() => {
    const q = window.matchMedia("(prefers-reduced-motion: reduce)");
    const on = () => setReduced(q.matches);
    on();
    q.addEventListener("change", on);
    return () => q.removeEventListener("change", on);
  }, []);

  const auto = count > 1 && !reduced && !paused;
  const go = (n: number) => setI(((n % count) + count) % count);
  const style = { "--hero-s": `${HERO_SECONDS}s` } as CSSProperties;

  return (
    <section
      aria-label="Destaque do dia"
      aria-roledescription="carrossel"
      className="hero relative isolate mt-3 grid overflow-hidden rounded-[1.75rem] bg-[#0e0d0c] text-white md:rounded-[2.25rem]"
      style={style}
      onMouseEnter={() => setHold(true)}
      onMouseLeave={() => setHold(false)}
      onFocus={() => setHold(true)}
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setHold(false); }}
      onKeyDown={(e) => {
        if (count < 2) return;
        if (e.key === "ArrowRight") { go(i + 1); e.preventDefault(); }
        if (e.key === "ArrowLeft") { go(i - 1); e.preventDefault(); }
      }}
    >
      <div aria-live={auto ? "off" : "polite"} className="grid min-h-[26rem] md:min-h-[32rem]">
        {items.map((it, n) => <Slide key={it.id} item={it} active={n === i} index={n} greeting={greeting} count={count} />)}
      </div>

      {count > 1 && (
        <div className="absolute inset-x-0 bottom-0 z-10 flex items-center gap-3 px-6 pb-5 md:px-12 md:pb-7">
          <div className="flex flex-1 gap-2" role="group" aria-label="Escolher destaque">
            {items.map((it, n) => (
              <button key={it.id} type="button" onClick={() => go(n)} aria-label={`Destaque ${n + 1} de ${count}: ${it.title}`} aria-current={n === i} className="hero-dot">
                <span className="hero-bar">
                  {n < i && <i className="hero-fill-done" />}
                  {n === i && (
                    <i
                      key={`${i}-${auto}`}
                      className={auto ? "hero-fill" : "hero-fill-done"}
                      style={{ animationPlayState: hold ? "paused" : "running" }}
                      onAnimationEnd={() => auto && go(i + 1)}
                    />
                  )}
                </span>
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1.5">
            <button type="button" onClick={() => go(i - 1)} className="hero-btn" aria-label="Destaque anterior"><Icon d="M15 6l-6 6 6 6" /></button>
            {!reduced && (
              <button type="button" onClick={() => setPaused((p) => !p)} className="hero-btn" aria-label={paused ? "Retomar a troca automática" : "Pausar a troca automática"} aria-pressed={paused}>
                <Icon d={paused ? "M8 5v14l11-7z" : "M9 5v14M15 5v14"} />
              </button>
            )}
            <button type="button" onClick={() => go(i + 1)} className="hero-btn" aria-label="Próximo destaque"><Icon d="M9 6l6 6-6 6" /></button>
          </div>
        </div>
      )}
    </section>
  );
}
