"use client";

import Link from "next/link";
import { useMemo } from "react";
import { Compact, Feature, Tile } from "@/components/cards";
import { Empty } from "@/components/empty";
import { ShelfSection } from "@/components/section";
import type { FeedEntry } from "@/lib/types";
import { useUrlState } from "./use-url-state";

export type Tab = { key: string; label: string };

/** Lista com abas por tipo e filtro de idioma que trocam na hora (estado local + URL), sem pedir nada ao servidor. */
export function FeedBody({ items: pool, tabs, langs, kinds, initialType, initialLang, empty }: {
  items: FeedEntry[];
  tabs: Tab[];
  langs: Tab[];
  kinds: FeedEntry["kind"][];
  initialType: string;
  initialLang: string;
  empty: string;
}) {
  const [v, set] = useUrlState(
    { type: { def: tabs[0].key, allowed: tabs.map((t) => t.key) }, lang: { def: "all", allowed: langs.map((x) => x.key) } },
    { type: initialType, lang: initialLang },
  );
  const tab = v.type;
  const l = v.lang;
  const items = useMemo(() => pool.filter((i) => (tab === tabs[0].key || i.kind === tab) && (l === "all" || i.lang === l)), [pool, tab, l, tabs]);

  const news = kinds.length === 1 && kinds[0] === "news";
  const [lead, ...rest] = items;
  const side = rest.slice(0, 4);
  const more = rest.slice(4);
  const W = "w-[15.5rem] md:w-[19rem]";
  const splitMedia = kinds.length === 2 && !kinds.includes("news") && kinds.includes("video") && tab === tabs[0].key;

  return (
    <>
      <div className="mt-6 flex flex-wrap items-end justify-between gap-3 border-b border-ln">
        {tabs.length > 1 ? (
          <div role="tablist" aria-label="Filtrar por tipo" className="tabs !border-0">
            {tabs.map((t) => (
              <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} tabIndex={tab === t.key ? 0 : -1} className="tab" onClick={() => set({ type: t.key })}>{t.label}</button>
            ))}
          </div>
        ) : <span />}
        <div role="group" aria-label="Filtrar por idioma" className="seg mb-2">
          {langs.map((x) => <button key={x.key} type="button" aria-pressed={l === x.key} onClick={() => set({ lang: x.key })}>{x.label}</button>)}
        </div>
      </div>
      <div key={`${tab}-${l}`} className="panel-in" role="tabpanel" aria-label="Itens">
        {items.length === 0 ? (
          <div className="mt-8"><Empty title={empty} action={<Link href="/sources" className="btn-ghost">Ajustar minhas fontes</Link>}>Ligue mais fontes ou troque o filtro.</Empty></div>
        ) : news ? (
          <>
            <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
              <Feature item={lead} tall priority />
              <div className="surface flex flex-col divide-y divide-ln p-3">
                {side.map((i) => <div key={i.id} className="py-2 first:pt-0 last:pb-0"><Compact item={i} /></div>)}
              </div>
            </div>
            {more.length > 0 && (
              <div className="mt-10 grid gap-x-5 gap-y-9 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
                {more.map((i) => <Tile key={i.id} item={i} />)}
              </div>
            )}
          </>
        ) : splitMedia ? (
          <>
            <div className="mt-6"><Feature item={lead} tall priority /></div>
            {(["video", "podcast"] as const).map((k) => {
              const list = rest.filter((i) => i.kind === k);
              return list.length ? (
                <ShelfSection key={k} title={k === "video" ? "Vídeos" : "Podcasts"} onMore={() => set({ type: k })} sub={k === "video" ? "Dos canais que você acompanha." : "Episódios novos."}>
                  {list.map((i) => <Tile key={i.id} item={i} className={W} />)}
                </ShelfSection>
              ) : null;
            })}
          </>
        ) : (
          <div className="mt-6 grid gap-x-5 gap-y-9 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
            {items.map((i, n) => <Tile key={i.id} item={i} priority={n < 4} />)}
          </div>
        )}
      </div>
    </>
  );
}
