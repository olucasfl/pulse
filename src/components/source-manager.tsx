"use client";

import { useMemo, useOptimistic, useState, useTransition } from "react";
import { removeCustomSource, setManySubscribed, setSubscribed } from "@/lib/actions";
import type { SourceEntry } from "@/lib/data";

const KINDS = [
  { key: "all", label: "Todas" },
  { key: "news", label: "Notícias" },
  { key: "community", label: "Comunidade" },
  { key: "video", label: "Vídeos" },
  { key: "podcast", label: "Podcasts" },
] as const;
const KIND_LABEL = { news: "Notícias", video: "YouTube", podcast: "Podcast", community: "Comunidade" } as const;
const PAGE = 60;

const norm = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
const host = (u: string) => {
  try {
    return new URL(u).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
};

export function SourceManager({ sources, scope = "catalog" }: { sources: SourceEntry[]; scope?: "mine" | "catalog" }) {
  const [state, setOptimistic] = useOptimistic(sources, (cur, patch: { ids: string[]; on: boolean } | { remove: string }) =>
    "remove" in patch ? cur.filter((s) => s.id !== patch.remove) : cur.map((s) => (patch.ids.includes(s.id) ? { ...s, subscribed: patch.on } : s)),
  );
  const [, start] = useTransition();
  const [q, setQ] = useState("");
  const [kind, setKind] = useState<(typeof KINDS)[number]["key"]>("all");
  const [lang, setLang] = useState<"all" | "pt" | "en">("all");
  const [status, setStatus] = useState<"all" | "on" | "off">(scope === "mine" ? "on" : "all");
  const [category, setCategory] = useState("all");
  const [limit, setLimit] = useState(PAGE);

  const categories = useMemo(() => {
    const m = new Map<string, number>();
    for (const s of state) if (s.category) m.set(s.category, (m.get(s.category) ?? 0) + 1);
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0], "pt"));
  }, [state]);

  const visible = useMemo(() => {
    const needle = norm(q.trim());
    return state
      .filter((s) => (kind === "all" || s.kind === kind) && (lang === "all" || s.lang === lang) && (category === "all" || s.category === category))
      .filter((s) => (status === "all" ? true : status === "on" ? s.subscribed : !s.subscribed))
      .filter((s) => !needle || norm(`${s.title} ${s.category ?? ""} ${host(s.feedUrl)}`).includes(needle))
      .sort((a, b) => Number(b.mine || (b.custom && b.subscribed)) - Number(a.mine || (a.custom && a.subscribed)) || a.title.localeCompare(b.title, "pt"));
  }, [state, q, kind, lang, status, category]);

  const active = state.filter((s) => s.subscribed).length;
  const toggle = (s: SourceEntry) => start(async () => { setOptimistic({ ids: [s.id], on: !s.subscribed }); await setSubscribed(s.id, !s.subscribed); });
  const bulk = (on: boolean) => {
    const ids = visible.filter((s) => s.subscribed !== on).map((s) => s.id);
    if (ids.length) start(async () => { setOptimistic({ ids, on }); await setManySubscribed(ids, on); });
  };
  const remove = (s: SourceEntry) => start(async () => { setOptimistic({ remove: s.id }); await removeCustomSource(s.id); });
  const reset = () => { setQ(""); setKind("all"); setLang("all"); setStatus(scope === "mine" ? "on" : "all"); setCategory("all"); setLimit(PAGE); };
  const filtering = q || kind !== "all" || lang !== "all" || status !== (scope === "mine" ? "on" : "all") || category !== "all";
  const shown = visible.slice(0, limit);
  const chip = (on: boolean) => ({ className: "chip", "aria-current": on, type: "button" as const });

  return (
    <section aria-label="Gerenciar fontes" className="mt-5">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <h2 className="sr-only">{scope === "mine" ? "Minhas fontes" : "Catálogo"}</h2>
        <p className="text-mu" aria-live="polite"><b className="text-tx">{active}</b> de {state.length} ativas</p>
      </div>

      <div className="mt-5 grid gap-3">
        <div>
          <label htmlFor="busca" className="sr-only">Buscar fontes</label>
          <input id="busca" type="search" value={q} onChange={(e) => { setQ(e.target.value); setLimit(PAGE); }} placeholder="Buscar por nome, assunto ou site" className="input !rounded-full !px-5" />
        </div>
        <div role="group" aria-label="Tipo" className="flex gap-2 overflow-x-auto pb-1">
          {KINDS.map((k) => <button key={k.key} onClick={() => { setKind(k.key); setLimit(PAGE); }} {...chip(kind === k.key)}>{k.label}</button>)}
        </div>
        <details className="group rounded-2xl border border-ln bg-sf open:pb-4">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-4 text-sm font-semibold marker:hidden [&::-webkit-details-marker]:hidden">
            <span>Filtros e ações em lote{filtering ? " (filtrando)" : ""}</span>
            <svg className="transition-transform duration-300 group-open:rotate-180" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M6 9l6 6 6-6" /></svg>
          </summary>
          <div className="flex flex-wrap gap-2 px-4">
            <label className="sr-only" htmlFor="cat">Categoria</label>
            <select id="cat" value={category} onChange={(e) => { setCategory(e.target.value); setLimit(PAGE); }} className="input input-auto">
              <option value="all">Todas as categorias</option>
              {categories.map(([c, n]) => <option key={c} value={c}>{c} ({n})</option>)}
            </select>
            <label className="sr-only" htmlFor="idioma">Idioma</label>
            <select id="idioma" value={lang} onChange={(e) => { setLang(e.target.value as typeof lang); setLimit(PAGE); }} className="input input-auto">
              <option value="all">Todos os idiomas</option>
              <option value="pt">Português</option>
              <option value="en">Inglês</option>
            </select>
            <label className="sr-only" htmlFor="estado">Estado</label>
            <select id="estado" value={status} onChange={(e) => { setStatus(e.target.value as typeof status); setLimit(PAGE); }} className="input input-auto">
              <option value="all">Ativas e desativadas</option>
              <option value="on">Só as ativas</option>
              <option value="off">Só as desativadas</option>
            </select>
            {filtering && <button type="button" onClick={reset} className="btn-ghost min-h-11">Limpar filtros</button>}
          </div>
          <div className="mx-4 mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-ln pt-4">
            <p className="text-sm text-mu" aria-live="polite">{visible.length} {visible.length === 1 ? "fonte" : "fontes"} {filtering ? "com esses filtros" : "no catálogo"}</p>
            <div className="flex gap-2">
              <button type="button" onClick={() => bulk(true)} disabled={visible.length === 0} className="btn-ghost min-h-10 disabled:opacity-50">Ativar as {visible.length}</button>
              <button type="button" onClick={() => bulk(false)} disabled={visible.length === 0} className="btn-ghost min-h-10 disabled:opacity-50">Desativar as {visible.length}</button>
            </div>
          </div>
        </details>
      </div>

      {visible.length === 0 ? (
        <p className="mt-8 rounded-3xl border border-dashed border-ln p-10 text-center text-mu">Nenhuma fonte com esses filtros. Tente outra busca ou adicione a sua lá em cima.</p>
      ) : (
        <ul className="stagger mt-6 grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {shown.map((s) => (
            <li key={s.id} className={`lift k-${s.kind} flex min-w-0 items-center gap-3 rounded-2xl border bg-sf p-4 ${s.subscribed ? "border-ln" : "border-ln opacity-80"}`}>
              <span aria-hidden className="grid size-11 flex-none place-items-center rounded-xl bg-[var(--k)] text-lg font-bold text-on-k">{s.title.trim().charAt(0).toUpperCase()}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{s.title}</p>
                <p className="truncate text-xs text-mu">
                  {KIND_LABEL[s.kind]}{s.category ? ` · ${s.category}` : ""}{s.lang ? ` · ${s.lang === "pt" ? "PT" : "EN"}` : ""}{s.mine ? " · sua" : ""}
                  {s.lastError ? <span className="text-warn"> · falhou na última coleta</span> : null}
                </p>
              </div>
              {s.mine && <button type="button" onClick={() => remove(s)} aria-label={`Remover ${s.title}`} className="min-h-11 flex-none rounded-full px-3 text-sm text-mu hover:bg-sf2 hover:text-tx">Remover</button>}
              <button type="button" role="switch" aria-checked={s.subscribed} aria-label={s.title} onClick={() => toggle(s)} className="sw" />
            </li>
          ))}
        </ul>
      )}
      {visible.length > shown.length && (
        <div className="py-8 text-center"><button type="button" onClick={() => setLimit(limit + PAGE)} className="btn-ghost">Mostrar mais ({visible.length - shown.length})</button></div>
      )}
    </section>
  );
}
