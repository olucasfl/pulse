"use client";

import Link from "next/link";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Empty } from "@/components/empty";
import { matchesQuery, passesThemes, searchText, themeCounts, THEME_GROUP_LABELS, type Theme, type ThemeGroupKind, type ThemedItem } from "@/lib/themes";
import { useUrlState } from "./use-url-state";

/**
 * Filtros da tela: busca livre (?q=) e "Meus temas" (?tema=a,b, seleção múltipla = união), tudo trocando na hora, via replaceState.
 * `pool` é a lista completa da tela (para casar cada item uma vez); `scope` é o que sobra depois dos outros filtros (tipo, idioma...).
 */
export function useThemeFilter<T extends ThemedItem & { id: string }>(pool: T[], themes: Theme[], initial: string) {
  const [v, set] = useUrlState({ tema: { def: "" } }, { tema: initial });
  const valid = useMemo(() => new Set(themes.map((t) => t.key)), [themes]);
  const selected = useMemo(() => v.tema.split(",").filter((k) => valid.has(k)), [v.tema, valid]);
  const { byItem } = useMemo(() => themeCounts(pool, themes), [pool, themes]);
  const text = useMemo(() => new Map(pool.map((i) => [i.id, searchText(i)])), [pool]);
  const write = (next: string[]) => set({ tema: next.join(",") }, { replace: true });

  // A busca mora na URL (?q=), mas é lida só no navegador: a primeira pintura do servidor é sempre a lista inteira.
  const [query, setQueryState] = useState("");
  useEffect(() => {
    const read = () => setQueryState(new URLSearchParams(window.location.search).get("q") ?? "");
    read();
    window.addEventListener("popstate", read);
    return () => window.removeEventListener("popstate", read);
  }, []);
  const setQuery = (q: string) => {
    setQueryState(q);
    const params = new URLSearchParams(window.location.search);
    if (q.trim()) params.set("q", q); else params.delete("q");
    const s = params.toString();
    window.history.replaceState(null, "", s ? `${window.location.pathname}?${s}` : window.location.pathname);
  };
  const q = query.trim();

  return {
    selected,
    query,
    setQuery,
    active: selected.length + (q ? 1 : 0),
    toggle: (k: string) => write(selected.includes(k) ? selected.filter((x) => x !== k) : [...selected, k]),
    clear: () => write([]),
    clearAll: () => { write([]); setQuery(""); },
    byItem,
    apply: <U extends { id: string }>(items: U[]) => items.filter((i) => passesThemes(byItem.get(i.id), selected) && (!q || matchesQuery(text.get(i.id) ?? "", q))),
    countsFor: (scope: { id: string }[]) => {
      const c = new Map<string, number>();
      for (const i of scope) for (const k of byItem.get(i.id) ?? []) c.set(k, (c.get(k) ?? 0) + 1);
      return c;
    },
  };
}

const ico = { width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const;
const GROUP_ORDER: ThemeGroupKind[] = ["assuntos", "interesses", "categorias"];

export function ThemeBar({ themes, counts, selected, onToggle, onClear, query, onQuery, onClearAll }: {
  themes: Theme[]; counts: Map<string, number>; selected: string[]; onToggle: (k: string) => void; onClear: () => void;
  query: string; onQuery: (q: string) => void; onClearAll: () => void;
}) {
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const id = useId();
  const q = query.trim();
  const active = selected.length + (q ? 1 : 0);
  const shown = useMemo(() => themes.filter((t) => (counts.get(t.key) ?? 0) > 0 || selected.includes(t.key)), [themes, counts, selected]);
  const groups = GROUP_ORDER.map((g) => ({ g, items: shown.filter((t) => t.group === g) })).filter((x) => x.items.length > 0);
  const label = (k: string) => themes.find((t) => t.key === k)?.label ?? k;

  useEffect(() => {
    if (!open) return;
    panel.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); btn.current?.focus(); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div className="mt-4" role="search" aria-label="Buscar e filtrar">
      <div className="flex flex-wrap items-center gap-2">
        <label className="relative block min-w-0 flex-1 basis-56 sm:max-w-sm">
          <span className="sr-only">Buscar nesta lista</span>
          <svg {...ico} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-mu"><circle cx="11" cy="11" r="6.5" /><path d="M20 20l-4-4" /></svg>
          <input type="search" value={query} onChange={(e) => onQuery(e.target.value)} placeholder="Buscar (ex.: Claude)" autoComplete="off" enterKeyHint="search" className="input !min-h-11 !rounded-full !pl-10 !pr-10" />
          {query && <button type="button" onClick={() => onQuery("")} aria-label="Limpar a busca" className="absolute right-1.5 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-full text-mu hover:bg-sf2 hover:text-tx"><svg {...ico} width={16} height={16}><path d="M6 6l12 12M18 6L6 18" /></svg></button>}
        </label>

        <div className="relative">
          <button ref={btn} type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls={id} aria-haspopup="dialog" className="chip !gap-2 !pl-3.5 font-medium text-tx">
            <svg {...ico}><path d="M4 6h16M7 12h10M10 18h4" /></svg>
            Filtros
            {active > 0 && <span className="grid min-w-5 place-items-center rounded-full bg-ac px-1.5 font-mono text-[11px] font-bold text-white" aria-label={`${active} ${active === 1 ? "filtro ativo" : "filtros ativos"}`}>{active}</span>}
          </button>
          {open && (
            <>
              <div className="fixed inset-0 z-40 bg-black/40 md:bg-transparent" onClick={() => setOpen(false)} aria-hidden />
              <div ref={panel} id={id} role="dialog" aria-label="Filtros" tabIndex={-1} className="fixed inset-x-0 bottom-0 z-50 max-h-[78dvh] overflow-y-auto rounded-t-3xl border border-ln bg-bg p-5 shadow-[0_-20px_60px_-20px_rgb(0_0_0/.5)] outline-none md:absolute md:inset-x-auto md:bottom-auto md:left-0 md:top-[calc(100%+.5rem)] md:w-[32rem] md:max-w-[calc(100vw-8rem)] md:rounded-2xl md:shadow-[0_24px_60px_-24px_rgb(0_0_0/.45)]">
                <div className="mb-4 flex items-center justify-between gap-3">
                  <h2 className="text-lg font-bold tracking-tight">Filtros <span className="font-mono text-sm font-medium text-mu">{active === 0 ? "nenhum ativo" : `${active} ${active === 1 ? "ativo" : "ativos"}`}</span></h2>
                  <button type="button" onClick={() => { setOpen(false); btn.current?.focus(); }} aria-label="Fechar filtros" className="grid size-9 place-items-center rounded-full text-mu hover:bg-sf2 hover:text-tx"><svg {...ico}><path d="M6 6l12 12M18 6L6 18" /></svg></button>
                </div>
                {groups.length === 0 && <p className="text-sm text-mu">Nenhum tema para esta lista ainda. Ligue mais fontes em Fontes.</p>}
                <div className="grid gap-5">
                  {groups.map(({ g, items }) => {
                    const n = items.filter((t) => selected.includes(t.key)).length;
                    return (
                      <section key={g} aria-label={THEME_GROUP_LABELS[g]}>
                        <h3 className="eyebrow mb-2">{THEME_GROUP_LABELS[g]}{n > 0 && <span className="ml-2 text-ac2">{n} {n === 1 ? "ativo" : "ativos"}</span>}</h3>
                        <div className="flex flex-wrap gap-2">
                          {items.map((t) => (
                            <button key={t.key} type="button" className="chip" aria-pressed={selected.includes(t.key)} onClick={() => onToggle(t.key)}>
                              {t.label} <span className="ml-1.5 font-mono text-xs opacity-70">{counts.get(t.key) ?? 0}</span>
                            </button>
                          ))}
                        </div>
                      </section>
                    );
                  })}
                </div>
                <div className="mt-6 flex items-center justify-between gap-3 border-t border-ln pt-4">
                  <button type="button" onClick={onClear} disabled={selected.length === 0} className="text-sm font-semibold underline underline-offset-4 disabled:no-underline disabled:opacity-40">Limpar temas</button>
                  <button type="button" onClick={() => { setOpen(false); btn.current?.focus(); }} className="btn-primary">Ver resultados</button>
                </div>
              </div>
            </>
          )}
        </div>

        {active > 0 && <button type="button" onClick={onClearAll} className="inline-flex min-h-11 items-center px-2 text-sm font-semibold text-ac2 underline underline-offset-4">Limpar tudo</button>}
      </div>

      {active > 0 && (
        <ul className="mt-3 flex flex-wrap gap-2" aria-label="Filtros ativos">
          {q && (
            <li><button type="button" onClick={() => onQuery("")} aria-label={`Remover a busca por ${q}`} className="chip on !min-h-9 !gap-2 !px-3 text-sm">Busca: “{q}” <svg {...ico} width={14} height={14}><path d="M6 6l12 12M18 6L6 18" /></svg></button></li>
          )}
          {selected.map((k) => (
            <li key={k}><button type="button" onClick={() => onToggle(k)} aria-label={`Remover o filtro ${label(k)}`} className="chip on !min-h-9 !gap-2 !px-3 text-sm">{label(k)} <svg {...ico} width={14} height={14}><path d="M6 6l12 12M18 6L6 18" /></svg></button></li>
          ))}
        </ul>
      )}
      <p className="sr-only" aria-live="polite">{active === 0 ? "Nenhum filtro ativo" : `${active} ${active === 1 ? "filtro ativo" : "filtros ativos"}`}</p>
    </div>
  );
}

export function ThemeEmpty({ themes, selected, empty, query = "", onClearAll }: { themes: Theme[]; selected: string[]; empty: string; query?: string; onClearAll?: () => void }) {
  const q = query.trim();
  if (selected.length === 0 && !q) return <Empty title={empty} action={<Link href="/sources" className="btn-ghost">Ajustar minhas fontes</Link>}>Ligue mais fontes ou troque o filtro.</Empty>;
  const names = [q ? `“${q}”` : "", ...selected.map((k) => themes.find((t) => t.key === k)?.label ?? k)].filter(Boolean).join(" + ");
  return (
    <Empty title={`Nada de ${names} por aqui ainda.`} action={onClearAll ? <button type="button" onClick={onClearAll} className="btn-ghost">Limpar filtros</button> : <Link href="/sources" className="btn-ghost">Ligar fontes desse tema</Link>}>
      Nenhum item com esse filtro nesta lista. A busca olha título, resumo e fonte do que já foi carregado; para varrer tudo, peça ao Claude pelo MCP (search_library).
    </Empty>
  );
}
