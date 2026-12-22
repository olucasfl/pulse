"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { CommunityCard } from "@/components/community-card";
import { LiveRefresh } from "@/components/live-refresh";
import { PlayButton } from "@/components/play-button";
import type { CommunityEntry, CommunityLang, CommunityOrder, CommunityRow } from "@/lib/data";
import { ThemeBar, useThemeFilter } from "./theme-filter";
import type { Theme } from "@/lib/themes";
import { useUrlState } from "./use-url-state";

const LANGS: { key: CommunityLang; label: string }[] = [
  { key: "pt", label: "Português" },
  { key: "en", label: "Inglês" },
  { key: "all", label: "Todos" },
];
const ORDERS: { key: CommunityOrder; label: string }[] = [
  { key: "comentados", label: "Mais comentados" },
  { key: "recentes", label: "Mais recentes" },
];

/** Comunidade: idioma, ordem e área trocam na hora (tudo já veio do servidor), e a URL acompanha. */
function AreaButton({ name, n, on, onClick }: { name: string; n: number; on: boolean; onClick: () => void }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick} title={name} className="chip !flex !w-full min-w-0 !justify-between !gap-2 !rounded-xl !px-3.5 text-left">
      <span className="min-w-0 truncate">{name}</span>
      <span className="flex-none font-mono text-xs opacity-70">{n}</span>
    </button>
  );
}

export function CommunityBoard({ tops, list: all, hasScores, initial, themes }: {
  tops: Record<CommunityLang, CommunityEntry[]>;
  list: CommunityRow[];
  hasScores: boolean;
  themes: Theme[];
  initial: { lang: CommunityLang; ordem: CommunityOrder; fonte: string; tema: string };
}) {
  const [v, set] = useUrlState(
    { lang: { def: "pt", allowed: LANGS.map((x) => x.key) }, ordem: { def: "comentados", allowed: ORDERS.map((x) => x.key) }, fonte: { def: "" } },
    initial,
  );
  const lang = v.lang as CommunityLang;
  const order = v.ordem as CommunityOrder;
  const fonte = v.fonte;

  const th = useThemeFilter(all, themes, initial.tema);
  const top = useMemo(() => th.apply(tops[lang]), [th, tops, lang]);
  const list = useMemo(() => {
    const topIds = new Set(top.map((i) => i.id));
    const rest = th.apply(all.filter((r) => (lang === "all" || !r.srcLang || r.srcLang === lang) && !topIds.has(r.id)));
    return order === "recentes"
      ? rest.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
      : rest.sort((a, b) => b.heat - a.heat || b.publishedAt.localeCompare(a.publishedAt));
  }, [all, top, lang, order, th]);
  const themeCounts = useMemo(() => th.countsFor(all.filter((r) => lang === "all" || !r.srcLang || r.srcLang === lang)), [th, all, lang]);

  // Divisão por fonte: cada área com a sua contagem.
  const counts = new Map<string, number>();
  for (const i of list) counts.set(i.sourceTitle, (counts.get(i.sourceTitle) ?? 0) + 1);
  const areas = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  const shown = fonte ? list.filter((i) => i.sourceTitle === fonte) : list;
  const topics = top.slice(0, 10);
  const [moreTop, setMoreTop] = useState(false);

  return (
    <main className="mx-auto max-w-[90rem] pt-2">
      {/* Faixa de assuntos em movimento, com camadas que se deslocam na rolagem */}
      <section aria-label="Assuntos do momento" className="stage relative isolate overflow-hidden rounded-[1.75rem] px-5 py-8 md:rounded-[2.25rem] md:px-10 md:py-12">
        <span aria-hidden className="depth-1 absolute -left-16 -top-20 -z-10 size-72 rounded-full bg-ac/40 blur-3xl" />
        <span aria-hidden className="depth-2 absolute -bottom-24 right-10 -z-10 size-80 rounded-full bg-ac2/30 blur-3xl" />
        <p className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-wider text-white/70"><span className="live-dot" aria-hidden />{top.length + list.length} conversas agora</p>
        <h1 className="mt-2 max-w-3xl text-balance text-3xl font-bold leading-[1.05] tracking-tight text-white md:text-5xl">O que o pessoal está falando</h1>
        <p className="mt-3 max-w-2xl text-sm text-white/70 md:text-base">Assuntos do momento, mesmo sem virar notícia de portal. Não é jornalismo: é o que está rolando nas conversas.</p>
        {topics.length > 0 && (
          <div className="marquee-wrap mt-7" aria-hidden>
            <div className="marquee">
              {[...topics, ...topics].map((t, n) => (
                <span key={`${t.id}-${n}`} className="topic-pill !bg-white/10 !text-white !border-white/15"><b>{String((n % topics.length) + 1).padStart(2, "0")}</b>{t.title.length > 48 ? `${t.title.slice(0, 47)}…` : t.title}</span>
              ))}
            </div>
          </div>
        )}
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-[13rem_minmax(0,1fr)] xl:grid-cols-[13rem_minmax(0,1fr)_21rem]">
        {/* Esquerda: filtros e áreas */}
        <aside aria-label="Filtros" className="min-w-0 lg:sticky lg:top-20 lg:self-start">
          <LiveRefresh />
          <div className="mt-4 grid grid-cols-2 gap-x-3 gap-y-4 lg:grid-cols-1 lg:gap-y-5">
            <div className="col-span-2 min-w-0 lg:col-span-1">
              <p className="eyebrow">Idioma</p>
              <nav aria-label="Filtrar por idioma" className="seg mt-2 !grid !w-full grid-flow-col auto-cols-fr lg:!grid-flow-row lg:!rounded-2xl lg:[&>*]:!rounded-xl">
                {LANGS.map((x) => <button key={x.key} type="button" aria-pressed={lang === x.key} onClick={() => set({ lang: x.key })}>{x.label}</button>)}
              </nav>
            </div>
            <div className="col-span-2 min-w-0 lg:col-span-1">
              <p className="eyebrow">Ordem</p>
              <nav aria-label="Ordenar" className="seg mt-2 !grid !w-full grid-flow-col auto-cols-fr lg:!grid-flow-row lg:!rounded-2xl lg:[&>*]:!rounded-xl">
                {ORDERS.map((x) => <button key={x.key} type="button" aria-pressed={order === x.key} onClick={() => set({ ordem: x.key })}>{x.label}</button>)}
              </nav>
            </div>
            {areas.length > 0 && (
              <div className="col-span-2 min-w-0 lg:col-span-1">
                <p className="eyebrow">Áreas</p>
                {/* Celular: uma lista suspensa (cabe em qualquer tela). PC: lista vertical na lateral. */}
                <label className="mt-2 block lg:hidden">
                  <span className="sr-only">Filtrar por área</span>
                  <select value={fonte} onChange={(e) => set({ fonte: e.target.value })} className="input !min-h-11 !rounded-full">
                    <option value="">Todas ({list.length})</option>
                    {areas.map(([name, n]) => <option key={name} value={name}>{name} ({n})</option>)}
                  </select>
                </label>
                <ul className="mt-2 hidden gap-1 lg:grid lg:max-h-[46vh] lg:grid-cols-[minmax(0,1fr)] lg:overflow-y-auto lg:pr-1 [&>li]:min-w-0">
                  <li><AreaButton name="Todas" n={list.length} on={!fonte} onClick={() => set({ fonte: "" })} /></li>
                  {areas.map(([name, n]) => <li key={name}><AreaButton name={name} n={n} on={fonte === name} onClick={() => set({ fonte: name })} /></li>)}
                </ul>
              </div>
            )}
          </div>
        </aside>

        {/* Centro: as conversas */}
        <section aria-labelledby="conversas" className="min-w-0 xl:order-none">
          <h2 id="conversas" className="sect-title !mt-0 break-words">{fonte || "Conversas das suas fontes"}</h2>
          <ThemeBar themes={themes} counts={themeCounts} selected={th.selected} onToggle={th.toggle} onClear={th.clear} query={th.query} onQuery={th.setQuery} onClearAll={th.clearAll} />
          {shown.length > 0 ? (
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              {shown.map((i, n) => <CommunityCard key={i.id} item={i} delay={Math.min(n, 8)} />)}
            </div>
          ) : (
            <p className="mt-5 rounded-3xl border border-dashed border-ln p-8 text-center text-mu">
              {th.selected.length ? "Nada desse tema por aqui ainda. " : "Nenhuma conversa com esse filtro. "}<Link href="/sources" className="font-semibold text-tx underline underline-offset-4">Ajustar minhas fontes</Link>.
            </p>
          )}
        </section>

        {/* Direita: os 10 mais falados, só títulos */}
        <aside aria-labelledby="top10" className="lg:col-span-2 xl:col-span-1 xl:sticky xl:top-20 xl:self-start">
          <div className="surface p-5">
            <h2 id="top10" className="sect-title !text-xl">Mais comentados agora</h2>
            <p className="sect-sub">Cada fonte mede de um jeito; a ordem compara dentro da própria fonte.</p>
            {top.length > 0 ? (
              <ol className="mt-4 grid divide-y divide-ln">
                {top.map((i, n) => (
                  <li key={i.id} className={`flex items-baseline gap-3 py-2.5 ${n >= 5 && !moreTop ? "max-xl:hidden" : ""}`}>
                    <span className="w-6 shrink-0 font-mono text-sm font-semibold tabular-nums text-ac2" aria-hidden>{String(n + 1).padStart(2, "0")}</span>
                    <PlayButton item={i} className="min-w-0 text-left">
                      <span className="line-clamp-2 break-words text-sm font-semibold leading-snug tracking-tight">{i.title}</span>
                      <span className="mt-0.5 block truncate text-xs text-mu">{i.sourceTitle}{i.metric ? ` · ${i.metric}` : ""}</span>
                    </PlayButton>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="mt-4 text-sm text-mu">{hasScores ? "Nada com esse idioma no ranking agora. Tente Inglês ou Todos." : "O ranking aparece assim que as fontes Em alta forem coletadas. Recarregue em alguns instantes."}</p>
            )}
            {top.length > 5 && (
              <button type="button" onClick={() => setMoreTop((m) => !m)} aria-expanded={moreTop} className="mt-3 text-sm font-semibold underline underline-offset-4 xl:hidden">{moreTop ? "Mostrar menos" : `Ver os ${Math.min(top.length, 10)}`}</button>
            )}
          </div>
        </aside>
      </div>
    </main>
  );
}
