"use client";

import { useOptimistic, useTransition } from "react";
import { setLike, setSaved } from "@/lib/actions";
import { QueueButton, useQueue } from "./queue";

interface State { liked: -1 | 0 | 1; saved: boolean }

const base = "grid place-items-center rounded-xl border border-ln text-mu transition-[background,color,transform] hover:bg-sf2 active:scale-90";
const on = "border-ac2 bg-sf2 text-ac2 pop";

/** Reage na hora (useOptimistic); a gravação no servidor acontece em segundo plano. */
export function ItemActions({ id, liked, saved, url, compact = false, className = "" }: { id: string; liked: -1 | 0 | 1; saved: boolean; url: string; compact?: boolean; className?: string }) {
  const [state, apply] = useOptimistic<State, Partial<State>>({ liked, saved }, (s, patch) => ({ ...s, ...patch }));
  const [, start] = useTransition();

  const like = (v: -1 | 1) => {
    const next = state.liked === v ? 0 : v;
    start(async () => {
      apply({ liked: next });
      await setLike(id, next);
    });
  };
  const save = () => {
    start(async () => {
      apply({ saved: !state.saved });
      await setSaved(id, !state.saved);
    });
  };

  const queued = useQueue().has(id);
  const sz = compact ? "size-11 rounded-xl md:size-9 md:rounded-lg" : "size-11";
  return (
    <div className={`${compact ? "mt-2 gap-1.5" : "mt-3 gap-2"} flex ${className}`}>
      <button type="button" onClick={() => like(1)} aria-label="Gostei" aria-pressed={state.liked === 1} className={`${base} ${sz} ${state.liked === 1 ? on : ""}`}><svg width="18" height="18" viewBox="0 0 24 24" fill={state.liked === 1 ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M7 11v9H4v-9zM7 11l4-7a2 2 0 0 1 2 2v4h6a2 2 0 0 1 2 2.3l-1.2 6A2 2 0 0 1 17.8 20H7" /></svg></button>
      <button type="button" onClick={() => like(-1)} aria-label="Não quero ver algo assim" aria-pressed={state.liked === -1} className={`${base} ${sz} ${state.liked === -1 ? on : ""}`}><svg width="18" height="18" viewBox="0 0 24 24" fill={state.liked === -1 ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M7 13V4H4v9zM7 13l4 7a2 2 0 0 0 2-2v-4h6a2 2 0 0 0 2-2.3l-1.2-6A2 2 0 0 0 17.8 4H7" /></svg></button>
      <button type="button" onClick={save} aria-label={state.saved ? "Remover dos salvos" : "Salvar"} aria-pressed={state.saved} className={`${base} ${sz} ${state.saved ? on : ""}`}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill={state.saved ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"><path d="M6 4h12v17l-6-4-6 4z" /></svg>
      </button>
      <QueueButton id={id} className={`${base} ${sz} ${queued ? on : ""}`} />
      <a href={url} target="_blank" rel="noopener noreferrer" aria-label="Abrir no original" className={`${base} ${sz} ml-auto`}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" /></svg>
      </a>
    </div>
  );
}
