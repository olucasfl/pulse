"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { QueueButton, useQueue } from "@/components/queue";
import { nextInQueue } from "@/lib/queue";
import { markOpened, setLike, setProgress, setSaved } from "@/lib/actions";
import type { FeedEntry } from "@/lib/types";

type Mode = "full" | "mini";
interface Ctx {
  open: (item: FeedEntry) => void;
}

const PlayerCtx = createContext<Ctx>({ open: () => {} });
export const usePlayer = () => useContext(PlayerCtx);

const originLabel = (i: FeedEntry) => (i.kind === "video" ? "Abrir no YouTube" : i.kind === "podcast" ? "Abrir no site do podcast" : "Abrir no site");

const posKey = (id: string) => `pulse:pos:${id}`;
const readPos = (id: string): number => {
  try { return Number(localStorage.getItem(posKey(id))) || 0; } catch { return 0; }
};
const writePos = (id: string, sec: number) => {
  try { localStorage.setItem(posKey(id), String(Math.floor(sec))); } catch { /* sem armazenamento: só o servidor guarda */ }
};

/** Onde retomar: o segundo exato guardado no aparelho, ou a porcentagem do servidor. Perto do fim recomeça. */
function startAt(item: FeedEntry): number {
  const local = readPos(item.id);
  const dur = item.durationSec ?? 0;
  const sec = local > 5 ? local : dur && item.progressPct > 1 ? (item.progressPct / 100) * dur : 0;
  if (item.progressPct >= 95 || (dur && sec > dur - 10)) return 0;
  return sec > 5 ? Math.floor(sec) : 0;
}

const Ico = ({ d, fill = false, size = 20 }: { d: string; fill?: boolean; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill={fill ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>
);
const D = {
  down: "M6 9l6 6 6-6", up: "M6 15l6-6 6 6", x: "M6 6l12 12M18 6L6 18",
  up1: "M7 11v9H4v-9zM7 11l4-7a2 2 0 0 1 2 2v4h6a2 2 0 0 1 2 2.3l-1.2 6A2 2 0 0 1 17.8 20H7",
  down1: "M7 13V4H4v9zM7 13l4 7a2 2 0 0 0 2-2v-4h6a2 2 0 0 0 2-2.3l-1.2-6A2 2 0 0 0 17.8 4H7",
  save: "M6 4h12v17l-6-4-6 4z", ext: "M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5",
  play: "M8 5v14l11-7z", pause: "M8 5h3v14H8zM13 5h3v14h-3z",
};

const btn = "grid size-11 shrink-0 place-items-center rounded-xl border border-ln text-mu transition-[background,color,transform] hover:bg-sf2 active:scale-90";
const btnOn = "border-ac2 bg-sf2 text-ac2";

export function PlayerProvider({ children }: { children: ReactNode }) {
  const [item, setItem] = useState<FeedEntry | null>(null);
  const [mode, setMode] = useState<Mode>("full");
  const [liked, setLiked] = useState<-1 | 0 | 1>(0);
  const [saved, setSavedState] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [pct, setPct] = useState(0);
  const [start, setStart] = useState(0);
  const queue = useQueue();
  const [autoNext, setAutoNext] = useState(() => {
    try { return typeof localStorage === "undefined" || localStorage.getItem("pulse:autonext") !== "off"; } catch { return true; }
  });
  const toggleAuto = () => { setAutoNext(!autoNext); try { localStorage.setItem("pulse:autonext", autoNext ? "off" : "on"); } catch { /* só nesta sessão */ } };
  const audio = useRef<HTMLAudioElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const cur = useRef({ id: "", sec: 0, dur: 0 });
  const lastSaved = useRef(0);

  const flush = useCallback((final: boolean) => {
    const { id, sec, dur } = cur.current;
    if (!id || !dur) return;
    writePos(id, sec);
    void setProgress(id, (sec / dur) * 100, final);
  }, []);

  const open = useCallback((next: FeedEntry) => {
    if (cur.current.id && cur.current.id !== next.id) flush(true);
    cur.current = { id: next.id, sec: 0, dur: next.durationSec ?? 0 };
    setItem(next);
    setLiked(next.liked);
    setSavedState(next.saved);
    setPlaying(false);
    setPct(next.progressPct);
    setStart(startAt(next));
    setMode("full");
    void markOpened(next.id);
  }, [flush]);

  // Próximo da fila "Ver depois" que dá para tocar aqui (vídeo ou podcast).
  const nextItem = nextInQueue(queue.items, item?.id ?? null, (x) => !!x.embedId || !!x.mediaUrl);
  const nextRef = useRef<{ next: FeedEntry | null; auto: boolean }>({ next: null, auto: true });
  useEffect(() => { nextRef.current = { next: nextItem, auto: autoNext }; });
  const ended = useCallback(() => {
    flush(true);
    const { next, auto } = nextRef.current;
    if (auto && next) open(next);
  }, [flush, open]);
  const playNext = () => { if (nextItem) { flush(true); open(nextItem); } };

  const close = useCallback(() => {
    flush(true);
    cur.current = { id: "", sec: 0, dur: 0 };
    setItem(null);
  }, [flush]);

  useEffect(() => {
    if (!item) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMode("mini");
    const onHide = () => flush(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener("pagehide", onHide);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("pagehide", onHide); };
  }, [item, flush]);

  const tick = useCallback((sec: number, dur: number) => {
    if (!cur.current.id || !dur) return;
    cur.current.sec = sec;
    cur.current.dur = dur;
    setPct((sec / dur) * 100);
    const now = Date.now();
    if (now - lastSaved.current >= 15_000) { lastSaved.current = now; flush(false); }
  }, [flush]);

  // Vídeo: o player do YouTube avisa a posição por mensagens (enablejsapi).
  useEffect(() => {
    if (!item?.embedId) return;
    const onMsg = (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow || typeof e.data !== "string") return;
      let m: { event?: string; info?: { currentTime?: number; duration?: number; playerState?: number } | number };
      try { m = JSON.parse(e.data); } catch { return; }
      const info = typeof m.info === "object" ? m.info : undefined;
      if (m.event === "infoDelivery" && info) {
        if (info.currentTime != null) tick(info.currentTime, info.duration || cur.current.dur);
        if (info.duration) cur.current.dur = info.duration;
        if (info.playerState != null) {
          setPlaying(info.playerState === 1);
          if (info.playerState === 2) flush(true);
          if (info.playerState === 0) ended();
        }
      }
    };
    window.addEventListener("message", onMsg);
    return () => window.removeEventListener("message", onMsg);
  }, [item, tick, flush, ended]);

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

  const react = (v: -1 | 1) => {
    if (!item) return;
    const next = liked === v ? 0 : v;
    setLiked(next);
    void setLike(item.id, next);
  };
  const toggleSave = () => {
    if (!item) return;
    setSavedState(!saved);
    void setSaved(item.id, !saved);
  };
  const togglePlay = () => {
    const a = audio.current;
    if (!a) return;
    if (a.paused) void a.play(); else a.pause();
  };

  const isAudio = !!item?.mediaUrl;
  const isVideo = !!item?.embedId;
  const full = mode === "full";

  return (
    <PlayerCtx.Provider value={{ open }}>
      {children}
      {item && (
        /* Uma só árvore nos dois modos: o vídeo/áudio continua tocando ao minimizar e ao navegar. */
        <div className={full ? "stage-page fixed inset-0 z-40 overflow-y-auto bg-bg" : "mini fixed inset-x-3 bottom-[5.5rem] z-30 md:inset-x-auto md:bottom-6 md:right-6 md:w-[25rem]"}>
          <div className={full ? "mx-auto max-w-3xl px-4 pb-12 pt-3" : "overflow-hidden rounded-2xl border border-ln bg-bg2 shadow-[0_24px_60px_-20px_rgb(0_0_0/.55)]"}>
            {full && (
              <div className="flex min-h-12 items-center gap-2">
                <button aria-label="Minimizar player" onClick={() => setMode("mini")} className={btn}><Ico d={D.down} /></button>
                <div className="flex-1 text-center font-mono text-[11px] uppercase tracking-wider text-mu">Tocando agora</div>
                <button aria-label="Fechar player" onClick={close} className={btn}><Ico d={D.x} size={18} /></button>
              </div>
            )}
            {isVideo && (
              <div className={`aspect-video overflow-hidden bg-black ${full ? "mt-2 rounded-2xl" : ""}`}>
                <iframe
                  ref={frame}
                  key={item.id}
                  title={item.title}
                  src={`https://www.youtube-nocookie.com/embed/${item.embedId}?autoplay=1&rel=0&playsinline=1&enablejsapi=1&start=${start}`}
                  allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                  allowFullScreen
                  onLoad={() => frame.current?.contentWindow?.postMessage(JSON.stringify({ event: "listening", id: 1, channel: "widget" }), "*")}
                  className="size-full border-0"
                />
              </div>
            )}
            {!isVideo && full && item.imageUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={item.imageUrl} alt="" className="mx-auto mt-2 aspect-square w-full max-w-xs rounded-2xl object-cover" />
            )}

            {isAudio && (
              <audio
                ref={audio}
                key={item.id}
                src={item.mediaUrl!}
                controls={full}
                autoPlay
                preload="metadata"
                className={full ? "mt-4 w-full" : "hidden"}
                onLoadedMetadata={(e) => {
                  const a = e.currentTarget;
                  cur.current.dur = a.duration || cur.current.dur;
                  if (start > 0 && start < a.duration - 10) a.currentTime = start;
                }}
                onTimeUpdate={(e) => tick(e.currentTarget.currentTime, e.currentTarget.duration)}
                onPlay={() => setPlaying(true)}
                onPause={() => { setPlaying(false); flush(true); }}
                onEnded={() => { setPlaying(false); ended(); }}
              />
            )}

            {full ? (
              <>
                <p className="mt-5 font-mono text-[11px] uppercase tracking-wider text-mu">{item.sourceTitle}</p>
                <h2 className="mt-1 text-2xl font-semibold leading-tight tracking-tight md:text-3xl">{item.title}</h2>
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <button onClick={() => react(1)} aria-label="Gostei" aria-pressed={liked === 1} className={`${btn} ${liked === 1 ? btnOn : ""}`}><Ico d={D.up1} fill={liked === 1} /></button>
                  <button onClick={() => react(-1)} aria-label="Não quero ver algo assim" aria-pressed={liked === -1} className={`${btn} ${liked === -1 ? btnOn : ""}`}><Ico d={D.down1} fill={liked === -1} /></button>
                  <button onClick={toggleSave} aria-label={saved ? "Remover dos salvos" : "Salvar"} aria-pressed={saved} className={`${btn} ${saved ? btnOn : ""}`}><Ico d={D.save} fill={saved} /></button>
                  <QueueButton id={item.id} className={btn} size={20} />
                  {nextItem && <button onClick={playNext} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-ln px-4 text-sm font-semibold text-mu hover:bg-sf2">Próximo da fila <Ico d="M6 5v14l9-7zM18 5v14" size={16} /></button>}
                  <a href={item.url} target="_blank" rel="noopener noreferrer" className="ml-auto inline-flex min-h-11 items-center gap-2 rounded-xl border border-ln px-4 text-sm font-semibold text-mu hover:bg-sf2">
                    {originLabel(item)} <Ico d={D.ext} size={16} />
                  </a>
                </div>
                {queue.items.length > 0 && (
                  <label className="mt-4 flex min-h-8 items-center gap-2 text-sm text-mu">
                    <input type="checkbox" checked={autoNext} onChange={toggleAuto} className="size-4 accent-[var(--ac)]" />
                    Tocar o próximo da fila ao terminar ({queue.items.length} em Ver depois)
                  </label>
                )}
                {item.summary && <p className="mt-5 text-sm leading-relaxed text-mu">{item.summary}</p>}
                {item.kind === "podcast" && (
                  <a href={`https://open.spotify.com/search/${encodeURIComponent(`${item.sourceTitle} ${item.title}`)}`} target="_blank" rel="noopener noreferrer" className="mt-4 inline-flex min-h-10 items-center rounded-lg border border-ln px-4 text-sm font-semibold text-mu hover:bg-sf2">
                    Procurar no Spotify
                  </a>
                )}
                {pct > 1 && <p className="mt-5 font-mono text-[11px] text-mu">Você parou em {Math.round(pct)}%. O Pulse guarda o ponto e continua de lá na próxima vez.</p>}
              </>
            ) : (
              <>
                <div className="h-1 bg-sf2" aria-hidden><div className="h-full bg-ac transition-[width] duration-500" style={{ width: `${Math.min(100, pct)}%` }} /></div>
                <div className="flex items-center gap-1.5 p-2">
                  {isAudio && (
                    <button aria-label={playing ? "Pausar" : "Tocar"} onClick={togglePlay} className={`${btn} bg-tx text-bg hover:bg-tx`}><Ico d={playing ? D.pause : D.play} fill /></button>
                  )}
                  <button onClick={() => setMode("full")} aria-label="Abrir player em tela cheia" className="min-w-0 flex-1 px-1.5 text-left">
                    <span className="block truncate text-sm font-semibold">{item.title}</span>
                    <span className="block truncate text-xs text-mu">{item.sourceTitle}</span>
                  </button>
                  <button onClick={() => react(1)} aria-label="Gostei" aria-pressed={liked === 1} className={`${btn} hidden sm:grid ${liked === 1 ? btnOn : ""}`}><Ico d={D.up1} fill={liked === 1} size={18} /></button>
                  <button onClick={toggleSave} aria-label={saved ? "Remover dos salvos" : "Salvar"} aria-pressed={saved} className={`${btn} ${saved ? btnOn : ""}`}><Ico d={D.save} fill={saved} size={18} /></button>
                  <QueueButton id={item.id} className={`${btn} hidden sm:grid`} />
                  {nextItem && <button aria-label="Próximo da fila" onClick={playNext} className={btn}><Ico d="M6 5v14l9-7zM18 5v14" size={18} /></button>}
                  <button aria-label="Expandir" onClick={() => setMode("full")} className={btn}><Ico d={D.up} size={18} /></button>
                  <button aria-label="Fechar player" onClick={close} className={btn}><Ico d={D.x} size={18} /></button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </PlayerCtx.Provider>
  );
}
