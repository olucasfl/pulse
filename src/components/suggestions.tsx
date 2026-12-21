"use client";

import { useOptimistic, useTransition } from "react";
import { setSubscribed } from "@/lib/actions";

export interface SuggestionView {
  id: string;
  title: string;
  kind: "news" | "video" | "podcast" | "community";
  category: string | null;
  lang: "pt" | "en" | null;
  reason: string;
}

const KIND = { news: "Notícias", video: "Vídeos", podcast: "Podcast", community: "Comunidade" } as const;

/** Fontes sugeridas a partir do que a pessoa assiste, com "Ligar" de um clique. `compact` é a faixa curta do Início. */
export function Suggestions({ items, compact = false }: { items: SuggestionView[]; compact?: boolean }) {
  const [list, hide] = useOptimistic(items, (cur, id: string) => cur.filter((s) => s.id !== id));
  const [, start] = useTransition();
  if (list.length === 0) return null;
  return (
    <section aria-labelledby={compact ? "sug-home-t" : "sug-t"} className={compact ? "mt-14 md:mt-20" : "mt-8 rounded-3xl border border-ln bg-sf p-5 md:p-7"}>
      <h2 id={compact ? "sug-home-t" : "sug-t"} className={compact ? "text-2xl font-bold tracking-tight md:text-3xl" : "text-xl font-bold tracking-tight md:text-2xl"}>Sugestões para você</h2>
      <p className="mt-1 text-mu">Fontes parecidas com o que você assiste. Elas só entram no seu Pulse se você ligar.</p>
      <ul className={`mt-5 grid grid-cols-[minmax(0,1fr)] gap-3 ${compact ? "sm:grid-cols-2 lg:grid-cols-3" : "sm:grid-cols-2"}`}>
        {list.slice(0, compact ? 3 : 6).map((s) => (
          <li key={s.id} className="flex min-w-0 items-center gap-3 rounded-2xl border border-ln bg-bg p-4">
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{s.title}</p>
              <p className="mt-0.5 truncate text-xs text-mu">{KIND[s.kind]}{s.category ? ` · ${s.category}` : ""}{s.lang ? ` · ${s.lang === "pt" ? "Português" : "Inglês"}` : ""}</p>
              <p className="mt-1 truncate text-sm text-mu">{s.reason}</p>
            </div>
            <button
              type="button"
              className="btn-ghost min-h-11 flex-none"
              aria-label={`Ligar ${s.title}`}
              onClick={() => start(async () => { hide(s.id); await setSubscribed(s.id, true); })}
            >
              Ligar
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
