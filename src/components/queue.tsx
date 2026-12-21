"use client";

import { createContext, useContext, useMemo, useOptimistic, useTransition, type ReactNode } from "react";
import { moveQueued, setQueued } from "@/lib/actions";
import type { FeedEntry } from "@/lib/types";

interface Ctx {
  /** Fila em ordem (o primeiro é o próximo). */
  items: FeedEntry[];
  has: (id: string) => boolean;
  toggle: (id: string) => void;
  remove: (id: string) => void;
  move: (id: string, dir: -1 | 1) => void;
}

const QueueCtx = createContext<Ctx>({ items: [], has: () => false, toggle: () => {}, remove: () => {}, move: () => {} });
export const useQueue = () => useContext(QueueCtx);

type Patch = { type: "toggle" | "remove"; id: string } | { type: "move"; id: string; dir: -1 | 1 };

/** Fila "Ver depois": reage na hora (otimista) e grava em segundo plano. Os itens novos vêm do servidor. */
export function QueueProvider({ items: server, children }: { items: FeedEntry[]; children: ReactNode }) {
  const [items, apply] = useOptimistic(server, (cur, p: Patch) => {
    if (p.type !== "move") { if (p.type === "remove") return cur.filter((x) => x.id !== p.id); return cur.some((x) => x.id === p.id) ? cur.filter((x) => x.id !== p.id) : [...cur, { id: p.id } as FeedEntry]; }
    const i = cur.findIndex((x) => x.id === p.id);
    const j = i + p.dir;
    if (i < 0 || j < 0 || j >= cur.length) return cur;
    const next = [...cur];
    [next[i], next[j]] = [next[j], next[i]];
    return next;
  });
  const [, start] = useTransition();

  const value = useMemo<Ctx>(() => {
    const ids = new Set(items.map((x) => x.id));
    return {
      items: items.filter((x) => x.title),
      has: (id) => ids.has(id),
      toggle: (id) => start(async () => { apply({ type: "toggle", id }); await setQueued(id, !ids.has(id)); }),
      remove: (id) => start(async () => { apply({ type: "remove", id }); await setQueued(id, false); }),
      move: (id, dir) => start(async () => { apply({ type: "move", id, dir }); await moveQueued(id, dir); }),
    };
  }, [items, apply]);

  return <QueueCtx.Provider value={value}>{children}</QueueCtx.Provider>;
}

export function QueueButton({ id, className = "", size = 18, label = false }: { id: string; className?: string; size?: number; label?: boolean }) {
  const { has, toggle } = useQueue();
  const on = has(id);
  return (
    <button type="button" onClick={() => toggle(id)} aria-pressed={on} aria-label={on ? "Tirar de Ver depois" : "Ver depois"} title={on ? "Tirar de Ver depois" : "Ver depois"} className={className}>
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        {on ? <path d="M5 12.5l4.5 4.5L19 7.5" /> : <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>}
      </svg>
      {label && <span>{on ? "Na fila" : "Ver depois"}</span>}
    </button>
  );
}
