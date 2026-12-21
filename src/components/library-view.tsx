"use client";

import { useMemo, useState } from "react";
import { RowItem, Tile } from "@/components/cards";
import { Empty } from "@/components/empty";
import type { FeedEntry } from "@/lib/types";

type Tab = "resume" | "saved" | "liked" | "history";
type Kind = "all" | FeedEntry["kind"];
const KINDS: { key: Kind; label: string }[] = [
  { key: "all", label: "Tudo" }, { key: "news", label: "Notícias" }, { key: "video", label: "Vídeos" }, { key: "podcast", label: "Podcasts" }, { key: "community", label: "Conversas" },
];
const norm = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
const EMPTY: Record<Tab, string> = {
  resume: "Nada em andamento. Quando você parar no meio de um vídeo ou episódio, ele aparece aqui.",
  saved: "Nada guardado ainda. Toque no marcador de qualquer item para salvar e ver depois.",
  liked: "Os itens que você marcar com o polegar para cima ficam aqui.",
  history: "Tudo o que você abrir aparece aqui, para ver de novo quando quiser.",
};

/** Biblioteca com abas, busca, filtro por tipo, ordem e troca entre grade e lista. */
export function LibraryView({ saved, history }: { saved: FeedEntry[]; history: FeedEntry[] }) {
  const lists = useMemo(() => {
    const all = new Map<string, FeedEntry>();
    for (const i of [...saved, ...history]) all.set(i.id, i);
    const everything = [...all.values()];
    return {
      resume: history.filter((h) => h.progressPct > 0 && h.progressPct < 100),
      saved,
      liked: everything.filter((i) => i.liked === 1),
      history,
    } satisfies Record<Tab, FeedEntry[]>;
  }, [saved, history]);

  const [tab, setTab] = useState<Tab>(lists.resume.length ? "resume" : "saved");
  const [q, setQ] = useState("");
  const [kind, setKind] = useState<Kind>("all");
  const [sort, setSort] = useState<"recent" | "title">("recent");
  const [view, setView] = useState<"grid" | "list">("grid");

  const tabs: { key: Tab; label: string }[] = [
    { key: "resume", label: "Continuar" }, { key: "saved", label: "Salvos" }, { key: "liked", label: "Curtidos" }, { key: "history", label: "Histórico" },
  ];
  const items = useMemo(() => {
    const needle = norm(q.trim());
    const out = lists[tab].filter((i) => (kind === "all" || i.kind === kind) && (!needle || norm(`${i.title} ${i.sourceTitle}`).includes(needle)));
    return sort === "title" ? [...out].sort((a, b) => a.title.localeCompare(b.title, "pt")) : out;
  }, [lists, tab, q, kind, sort]);

  return (
    <div className="mt-6">
      <div role="tablist" aria-label="Seções da biblioteca" className="tabs">
        {tabs.map((t) => (
          <button key={t.key} id={`lib-${t.key}`} role="tab" type="button" aria-selected={tab === t.key} aria-controls="painel-lib" onClick={() => setTab(t.key)} className="tab">
            {t.label}<span className="count">{lists[t.key].length}</span>
          </button>
        ))}
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <label htmlFor="lib-q" className="sr-only">Buscar na biblioteca</label>
        <input id="lib-q" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por título ou fonte" className="input !w-auto min-w-0 flex-1 basis-56 !rounded-full !px-5" />
        <select aria-label="Ordem" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} className="input input-auto">
          <option value="recent">Mais recentes</option>
          <option value="title">Título (A a Z)</option>
        </select>
        <div className="seg" role="group" aria-label="Modo de exibição">
          <button type="button" aria-pressed={view === "grid"} onClick={() => setView("grid")}>Grade</button>
          <button type="button" aria-pressed={view === "list"} onClick={() => setView("list")}>Lista</button>
        </div>
      </div>
      <div role="group" aria-label="Tipo" className="mt-3 flex gap-2 overflow-x-auto pb-1">
        {KINDS.map((k) => <button key={k.key} type="button" className="chip" aria-current={kind === k.key} onClick={() => setKind(k.key)}>{k.label}</button>)}
      </div>

      <div id="painel-lib" role="tabpanel" aria-labelledby={`lib-${tab}`} className="mt-6">
        {items.length === 0 ? (
          <Empty title={lists[tab].length === 0 ? "Nada por aqui ainda" : "Nada com esses filtros"}>{lists[tab].length === 0 ? EMPTY[tab] : "Tente outra busca ou outro tipo."}</Empty>
        ) : view === "grid" ? (
          <div className="grid gap-x-5 gap-y-9 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
            {items.map((i) => <Tile key={i.id} item={i} />)}
          </div>
        ) : (
          <div className="surface divide-y divide-ln px-2">
            {items.map((i) => <RowItem key={i.id} item={i} />)}
          </div>
        )}
      </div>
    </div>
  );
}
