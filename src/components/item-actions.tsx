"use client";

import { useOptimistic, useTransition } from "react";
import { setLike, setSaved } from "@/lib/actions";

interface State { liked: -1 | 0 | 1; saved: boolean }

const base = "grid size-11 place-items-center rounded-xl border border-ln text-mu transition-[background,color,transform] hover:bg-sf2 active:scale-90";
const on = "border-ac2 bg-sf2 text-ac2 pop";

/** Reage na hora (useOptimistic); a gravação no servidor acontece em segundo plano. */
export function ItemActions({ id, liked, saved, url }: { id: string; liked: -1 | 0 | 1; saved: boolean; url: string }) {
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

  return (
    <div className="mt-3 flex gap-2">
      <button type="button" onClick={() => like(1)} aria-label="Gostei" aria-pressed={state.liked === 1} className={`${base} ${state.liked === 1 ? on : ""}`}>👍</button>
      <button type="button" onClick={() => like(-1)} aria-label="Não quero ver algo assim" aria-pressed={state.liked === -1} className={`${base} ${state.liked === -1 ? on : ""}`}>👎</button>
      <button type="button" onClick={save} aria-label={state.saved ? "Remover dos salvos" : "Salvar"} aria-pressed={state.saved} className={`${base} ${state.saved ? on : ""}`}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill={state.saved ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"><path d="M6 4h12v17l-6-4-6 4z" /></svg>
      </button>
      <a href={url} target="_blank" rel="noopener noreferrer" aria-label="Abrir no original" className={`${base} ml-auto`}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" /></svg>
      </a>
    </div>
  );
}
