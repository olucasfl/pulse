"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { markOpened, setProgress } from "@/lib/actions";
import type { FeedEntry } from "@/lib/types";

type Mode = "full" | "mini";
interface Ctx {
  open: (item: FeedEntry) => void;
}

const PlayerCtx = createContext<Ctx>({ open: () => {} });
export const usePlayer = () => useContext(PlayerCtx);

const originLabel = (i: FeedEntry) => (i.kind === "video" ? "Abrir no YouTube" : i.kind === "podcast" ? "Abrir no site do podcast" : "Abrir no site");

export function PlayerProvider({ children }: { children: ReactNode }) {
  const [item, setItem] = useState<FeedEntry | null>(null);
  const [mode, setMode] = useState<Mode>("full");
  const audio = useRef<HTMLAudioElement>(null);
  const lastSaved = useRef(0);

  const open = useCallback((next: FeedEntry) => {
    setItem(next);
    setMode("full");
    void markOpened(next.id);
  }, []);

  useEffect(() => {
    if (!item) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMode("mini");
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [item]);

  const saveProgress = (final = false) => {
    const el = audio.current;
    if (!item || !el || !el.duration) return;
    const now = Date.now();
    if (!final && now - lastSaved.current < 15_000) return;
    lastSaved.current = now;
    void setProgress(item.id, (el.currentTime / el.duration) * 100);
  };

  // Controles na tela de bloqueio / fones / teclado de mídia (só vale para podcast, que é áudio nosso).
  useEffect(() => {
    if (!item?.mediaUrl || !("mediaSession" in navigator)) return;
    const ms = navigator.mediaSession;
    ms.metadata = new MediaMetadata({
      title: item.title,
      artist: item.sourceTitle,
      artwork: item.imageUrl ? [{ src: item.imageUrl }] : [],
    });
    const el = () => audio.current;
    const seek = (d: number) => { const a = el(); if (a) a.currentTime = Math.max(0, a.currentTime + d); };
    ms.setActionHandler("play", () => void el()?.play());
    ms.setActionHandler("pause", () => el()?.pause());
    ms.setActionHandler("seekbackward", (d) => seek(-(d.seekOffset ?? 15)));
    ms.setActionHandler("seekforward", (d) => seek(d.seekOffset ?? 30));
    ms.setActionHandler("seekto", (d) => { const a = el(); if (a && d.seekTime != null) a.currentTime = d.seekTime; });
    return () => {
      for (const a of ["play", "pause", "seekbackward", "seekforward", "seekto"] as const) ms.setActionHandler(a, null);
      ms.metadata = null;
    };
  }, [item]);

  const isAudio = !!item?.mediaUrl;
  const isVideo = !!item?.embedId;

  return (
    <PlayerCtx.Provider value={{ open }}>
      {children}
      {item && (
        <>
          {/* O elemento fica montado nos dois modos: minimizar não interrompe o som. */}
          <div
            className={
              mode === "full"
                ? "fixed inset-0 z-40 overflow-y-auto bg-bg"
                : "fixed inset-x-0 bottom-16 z-30 px-3 md:bottom-4 md:left-60"
            }
          >
            {mode === "full" ? (
              <div className="mx-auto max-w-2xl px-4 pb-10 pt-3">
                <div className="flex min-h-12 items-center gap-2">
                  <button aria-label="Minimizar player" onClick={() => setMode("mini")} className="grid size-11 place-items-center rounded-xl border border-ln text-mu hover:bg-sf2">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9l6 6 6-6" /></svg>
                  </button>
                  <div className="flex-1 text-center font-mono text-[11px] uppercase tracking-wider text-mu">Tocando agora</div>
                  <button aria-label="Fechar player" onClick={() => setItem(null)} className="grid size-11 place-items-center rounded-xl border border-ln text-mu hover:bg-sf2">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
                  </button>
                </div>
                {isVideo && (
                  <div className="mt-2 aspect-video overflow-hidden rounded-xl bg-black">
                    <iframe
                      title={item.title}
                      src={`https://www.youtube-nocookie.com/embed/${item.embedId}?autoplay=1&rel=0`}
                      allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                      allowFullScreen
                      className="size-full border-0"
                    />
                  </div>
                )}
                {!isVideo && item.imageUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={item.imageUrl} alt="" className="mx-auto mt-2 aspect-square w-full max-w-xs rounded-xl object-cover" />
                )}
                <p className="mt-5 font-mono text-[11px] uppercase tracking-wider text-mu">{item.sourceTitle}</p>
                <h2 className="mt-1 text-2xl font-semibold leading-tight tracking-tight">{item.title}</h2>
                {item.summary && <p className="mt-3 text-sm text-mu">{item.summary}</p>}
              </div>
            ) : (
              <div className="mx-auto flex max-w-3xl items-center gap-3 rounded-xl border border-ln bg-bg2 p-2.5 ">
                <button onClick={() => setMode("full")} aria-label="Abrir player em tela cheia" className="flex min-w-0 flex-1 items-center gap-3 text-left">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {item.imageUrl ? <img src={item.imageUrl} alt="" className="size-12 rounded-lg object-cover" /> : <span className="size-12 rounded-lg bg-sf2" />}
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">{item.title}</span>
                    <span className="block truncate text-xs text-mu">{item.sourceTitle}</span>
                  </span>
                </button>
                <button aria-label="Expandir" onClick={() => setMode("full")} className="grid size-11 place-items-center rounded-xl border border-ln text-mu hover:bg-sf2">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M6 15l6-6 6 6" /></svg>
                </button>
                <button aria-label="Fechar player" onClick={() => setItem(null)} className="grid size-11 place-items-center rounded-xl border border-ln text-mu hover:bg-sf2">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
                </button>
              </div>
            )}
            {isAudio && (
              <div className={mode === "full" ? "mx-auto max-w-2xl px-4" : "hidden"}>
                <audio
                  ref={audio}
                  key={item.id}
                  src={item.mediaUrl!}
                  controls
                  autoPlay
                  preload="metadata"
                  className="mt-4 w-full"
                  onTimeUpdate={() => saveProgress()}
                  onPause={() => saveProgress(true)}
                  onEnded={() => saveProgress(true)}
                />
              </div>
            )}
            {mode === "full" && (
              <div className="mx-auto mt-5 max-w-2xl px-4">
                <div className="flex flex-wrap items-center gap-3 rounded-xl border border-ln bg-sf p-4">
                  <div className="min-w-44 flex-1">
                    <p className="font-semibold">Não carregou ou não toca?</p>
                    <p className="text-xs text-mu">Abra direto na fonte. No celular abre o app; no computador, o site.</p>
                  </div>
                  <a href={item.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center rounded-lg border border-ln bg-sf2 px-4 text-sm font-semibold hover:bg-white/15">
                    {originLabel(item)}
                  </a>
                  {item.kind === "podcast" && (
                    <a href={`https://open.spotify.com/search/${encodeURIComponent(`${item.sourceTitle} ${item.title}`)}`} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center rounded-lg border border-ln bg-sf2 px-4 text-sm font-semibold hover:bg-white/15">
                      Procurar no Spotify
                    </a>
                  )}
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </PlayerCtx.Provider>
  );
}
