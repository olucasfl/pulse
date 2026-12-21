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

export function SourceManager({ sources }: { sources: SourceEntry[] }) {
  const [state, setOptimistic] = useOptimistic(sources, (cur, patch: { ids: string[]; on: boolean } | { remove: string }) =>
    "remove" in patch ? cur.filter((s) => s.id !== patch.remove) : cur.map((s) => (patch.ids.includes(s.id) ? { ...s, subscribed: patch.on } : s)),
  );
  const [, start] = useTransition();
  const [q, setQ] = useState("");
  const [kind, setKind] = useState<(typeof KINDS)[number]["key"]>("all");
  const [lang, setLang] = useState<"all" | "pt" | "en">("all");
  const [status, setStatus] = useState<"all" | "on" | "off">("all");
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
  const reset = () => { setQ(""); setKind("all"); setLang("all"); setStatus("all"); setCategory("all"); setLimit(PAGE); };
  const filtering = q || kind !== "all" || lang !== "all" || status !== "all" || category !== "all";
  const shown = visible.slice(0, limit);
  const chip = (on: boolean) => ({ className: "chip", "aria-current": on, type: "button" as const });

  return (
    <section aria-label="Gerenciar fontes" className="mt-8">
      <div className="rule flex flex-wrap items-baseline justify-between gap-2 pt-2">
        <h2 className="text-2xl font-bold">Catálogo de fontes</h2>
        <p className="text-mu" aria-live="polite">{active} de {state.length} ativas</p>
      </div>

      <div className="mt-4 grid gap-3">
        <div>
          <label htmlFor="busca" className="sr-only">Buscar fontes</label>
          <input id="busca" type="search" value={q} onChange={(e) => { setQ(e.target.value); setLimit(PAGE); }} placeholder="Buscar por nome, assunto ou site" className="input" />
        </div>
        <div role="group" aria-label="Tipo" className="flex gap-2 overflow-x-auto pb-1">
          {KINDS.map((k) => <button key={k.key} onClick={() => { setKind(k.key); setLimit(PAGE); }} {...chip(kind === k.key)}>{k.label}</button>)}
        </div>
        <div className="flex flex-wrap gap-2">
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
          {filtering && <button type="button" onClick={reset} className="btn-ghost">Limpar filtros</button>}
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-y border-ln py-3">
        <p className="text-sm text-mu" aria-live="polite">{visible.length} {visible.length === 1 ? "fonte" : "fontes"} {filtering ? "com esses filtros" : "no catálogo"}</p>
        <div className="flex gap-2">
          <button type="button" onClick={() => bulk(true)} disabled={visible.length === 0} className="btn-ghost min-h-10 disabled:opacity-50">Ativar as {visible.length}</button>
          <button type="button" onClick={() => bulk(false)} disabled={visible.length === 0} className="btn-ghost min-h-10 disabled:opacity-50">Desativar as {visible.length}</button>
        </div>
      </div>

      {visible.length === 0 ? (
        <p className="py-10 text-center text-mu">Nenhuma fonte com esses filtros. Tente outra busca ou adicione a sua acima.</p>
      ) : (
        <ul className="divide-y divide-ln">
          {shown.map((s) => (
            <li key={s.id} className="flex items-center gap-3 py-3">
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{s.title}</p>
                <p className="text-xs text-mu">
                  {KIND_LABEL[s.kind]}{s.category ? ` · ${s.category}` : ""}{s.lang ? ` · ${s.lang === "pt" ? "PT" : "EN"}` : ""}{s.mine ? " · adicionada por você" : ""}
                  {s.lastError ? <span className="text-warn"> · falhou na última coleta</span> : null}
                </p>
              </div>
              {s.mine && <button type="button" onClick={() => remove(s)} aria-label={`Remover ${s.title}`} className="min-h-11 rounded-lg px-3 text-sm text-mu hover:bg-sf2">Remover</button>}
              <button type="button" role="switch" aria-checked={s.subscribed} aria-label={s.title} onClick={() => toggle(s)}
                className={`relative h-7 w-12 flex-none rounded-full border border-ln ${s.subscribed ? "bg-ac" : "bg-sf2"}`}>
                <i className={`absolute left-0.5 top-0.5 size-5 rounded-full bg-white transition-transform ${s.subscribed ? "translate-x-5" : ""}`} />
              </button>
            </li>
          ))}
        </ul>
      )}
      {visible.length > shown.length && (
        <div className="py-4 text-center"><button type="button" onClick={() => setLimit(limit + PAGE)} className="btn-ghost">Mostrar mais ({visible.length - shown.length})</button></div>
      )}
    </section>
  );
}
