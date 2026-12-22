"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal, preconnect } from "react-dom";
import { QueueButton, useQueue } from "@/components/queue";
import { ActionBar, Art, btn, btnOn, coverOf, CopyLink, D, Description, Ico, pill, Scrubber, SidePanel, SpeedButton, Transport, VolumeControl, type Ctl } from "@/components/player-ui";
import { Reader } from "@/components/reader";
import { nextInQueue } from "@/lib/queue";
import { anchorBox, DEFAULT_DOCK, DOCK_KEY, nearestAnchor, nextSize, parseDock, stepAnchor, WIDTH, type Dock } from "@/lib/dock";
import { fmtTime } from "@/lib/view-format";
import { markOpened, reportUnplayable, setLike, setProgress, setSaved } from "@/lib/actions";
import type { FeedEntry } from "@/lib/types";

type Mode = "full" | "mini";
interface Ctx {
  /** Vídeo e podcast tocam no player; notícia e conversa abrem no modo leitura. */
  open: (item: FeedEntry) => void;
}

const PlayerCtx = createContext<Ctx>({ open: () => {} });
export const usePlayer = () => useContext(PlayerCtx);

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

const useSmall = () => {
  const [small, setSmall] = useState(false);
  useEffect(() => {
    const m = window.matchMedia("(max-width: 767px)");
    const f = () => setSmall(m.matches);
    f();
    m.addEventListener("change", f);
    return () => m.removeEventListener("change", f);
  }, []);
  return small;
};

type DocPip = { requestWindow: (o?: { width?: number; height?: number }) => Promise<Window> };
const docPip = (): DocPip | null => (typeof window !== "undefined" && "documentPictureInPicture" in window ? (window as unknown as { documentPictureInPicture: DocPip }).documentPictureInPicture : null);

const KIND_LABEL = { video: "Vídeo", podcast: "Podcast", news: "Notícia", community: "Conversa" } as const;

const pipBtn = "grid size-8 flex-none place-items-center rounded-full text-white/90 transition-colors hover:bg-white/15";

export function PlayerProvider({ children }: { children: ReactNode }) {
  const [item, setItem] = useState<FeedEntry | null>(null);
  const [reading, setReading] = useState<FeedEntry | null>(null);
  const [mode, setMode] = useState<Mode>("full");
  const [liked, setLiked] = useState<-1 | 0 | 1>(0);
  const [saved, setSavedState] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [dur, setDur] = useState(0);
  const [rate, setRateState] = useState(1);
  const [volume, setVolumeState] = useState(100);
  const [muted, setMuted] = useState(false);
  const [start, setStart] = useState(0);
  const [resume, setResume] = useState<number | null>(null);
  const [desc, setDesc] = useState("");
  const [dock, setDock] = useState<Dock>(() => {
    try { return typeof localStorage === "undefined" ? DEFAULT_DOCK : parseDock(localStorage.getItem(DOCK_KEY)); } catch { return DEFAULT_DOCK; }
  });
  const [dragging, setDragging] = useState(false);
  const [more, setMore] = useState(false);
  const [queueOpen, setQueueOpen] = useState(false);
  const [pip, setPip] = useState<Window | null>(null);
  preconnect("https://www.youtube-nocookie.com");
  preconnect("https://i.ytimg.com");
  const [playError, setPlayError] = useState<number | null>(null);
  // O player do YouTube leva um tempo para subir: até ele avisar que está pronto, mostramos a capa com um indicador.
  const [ready, setReady] = useState(false);
  const [pipOk] = useState(() => !!docPip());
  const small = useSmall();
  const queue = useQueue();
  const [autoNext, setAutoNext] = useState(() => {
    try { return typeof localStorage === "undefined" || localStorage.getItem("pulse:autonext") !== "off"; } catch { return true; }
  });
  const toggleAuto = () => { setAutoNext(!autoNext); try { localStorage.setItem("pulse:autonext", autoNext ? "off" : "on"); } catch { /* só nesta sessão */ } };
  const audio = useRef<HTMLAudioElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const cur = useRef({ id: "", sec: 0, dur: 0 });
  const lastSaved = useRef(0);
  const history = useRef<FeedEntry[]>([]);
  const prevItem = useRef<FeedEntry | null>(null);
  useEffect(() => { prevItem.current = item; }, [item]);

  const saveDock = (d: Dock) => { setDock(d); try { localStorage.setItem(DOCK_KEY, JSON.stringify(d)); } catch { /* só nesta sessão */ } };

  const flush = useCallback((final: boolean) => {
    const { id, sec, dur: d } = cur.current;
    if (!id || !d) return;
    writePos(id, sec);
    void setProgress(id, (sec / d) * 100, final);
  }, []);

  const begin = useCallback((next: FeedEntry) => {
    cur.current = { id: next.id, sec: 0, dur: next.durationSec ?? 0 };
    const s = startAt(next);
    setItem(next);
    setLiked(next.liked);
    setSavedState(next.saved);
    setPlaying(false);
    setTime(s);
    setDur(next.durationSec ?? 0);
    setStart(s);
    setResume(s > 0 ? s : null);
    setDesc("");
    setPlayError(null);
    setReady(false);
    setMore(false);
    setQueueOpen(false);
    if (!next.mediaUrl) setRateState(1);
    void markOpened(next.id);
  }, []);

  const open = useCallback((next: FeedEntry) => {
    if (next.kind === "news" || next.kind === "community") { setReading(next); return; }
    if (cur.current.id && cur.current.id !== next.id) {
      flush(true);
      const prev = history.current;
      const was = prevItem.current;
      if (was && prev[prev.length - 1]?.id !== was.id) prev.push(was);
    }
    begin(next);
    setMode("full");
  }, [flush, begin]);

  // Próximo da fila "Ver depois" que dá para tocar aqui (vídeo ou podcast).
  const nextItem = nextInQueue(queue.items, item?.id ?? null, (x) => !!x.embedId || !!x.mediaUrl);
  const nextRef = useRef<{ next: FeedEntry | null; auto: boolean }>({ next: null, auto: true });
  useEffect(() => { nextRef.current = { next: nextItem, auto: autoNext }; });
  const ended = useCallback(() => {
    flush(true);
    const { next, auto } = nextRef.current;
    if (auto && next) open(next);
  }, [flush, open]);
  const playNext = useCallback(() => { const n = nextRef.current.next; if (n) { flush(true); open(n); } }, [flush, open]);

  const close = useCallback(() => {
    flush(true);
    cur.current = { id: "", sec: 0, dur: 0 };
    setItem(null);
    setPlaying(false);
    setPip((w) => { try { w?.close(); } catch { /* já fechada */ } return null; });
  }, [flush]);

  // ---------- comandos de reprodução (um só: expandido, mini, janelinha e Media Session usam estes) ----------
  const yt = useCallback((func: string, args: unknown[] = []) => {
    frame.current?.contentWindow?.postMessage(JSON.stringify({ event: "command", func, args }), "*");
  }, []);
  const isAudio = !!item?.mediaUrl;
  const isVideo = !!item?.embedId;

  const seekTo = useCallback((s: number) => {
    const max = cur.current.dur || Infinity;
    const v = Math.max(0, Math.min(s, max));
    const a = audio.current;
    if (a) a.currentTime = v; else yt("seekTo", [v, true]);
    cur.current.sec = v;
    setTime(Math.floor(v));
  }, [yt]);
  const ctl: Ctl = {
    playing, time, dur, rate, volume, muted,
    toggle: () => { const a = audio.current; if (a) { if (a.paused) void a.play(); else a.pause(); } else yt(playing ? "pauseVideo" : "playVideo"); },
    seekBy: (d) => seekTo(cur.current.sec + d),
    seekTo,
    setRate: (r) => { const a = audio.current; if (a) a.playbackRate = r; else yt("setPlaybackRate", [r]); setRateState(r); },
    setVolume: (v) => {
      const a = audio.current;
      if (a) { a.volume = v / 100; a.muted = false; } else { yt("setVolume", [v]); yt("unMute"); }
      setVolumeState(v); setMuted(false);
    },
    toggleMute: () => { const a = audio.current; const m = !muted; if (a) a.muted = m; else yt(m ? "mute" : "unMute"); setMuted(m); },
  };
  const ctlRef = useRef(ctl);
  useEffect(() => { ctlRef.current = ctl; });

  const tick = useCallback((sec: number, d: number) => {
    if (!cur.current.id) return;
    cur.current.sec = sec;
    if (d) cur.current.dur = d;
    setTime(Math.floor(sec));
    if (d) setDur(d);
    const now = Date.now();
    if (cur.current.dur && now - lastSaved.current >= 15_000) { lastSaved.current = now; flush(false); }
  }, [flush]);

  useEffect(() => {
    if (ready || !item?.embedId) return;
    const t = setTimeout(() => setReady(true), 7000);
    return () => clearTimeout(t);
  }, [ready, item]);

  // Vídeo: o player do YouTube avisa posição, estado, volume e velocidade por mensagens (enablejsapi).
  useEffect(() => {
    if (!item?.embedId) return;
    const onMsg = (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow || typeof e.data !== "string") return;
      let m: { event?: string; info?: { currentTime?: number; duration?: number; playerState?: number; volume?: number; muted?: boolean; playbackRate?: number } | number };
      try { m = JSON.parse(e.data); } catch { return; }
      const info = typeof m.info === "object" ? m.info : undefined;
      if (m.event) setReady(true);
      // O YouTube avisa quando o vídeo não toca: 100 = privado ou removido; 101/150/153 = o dono não deixa embutir.
      if (m.event === "onError" && typeof m.info === "number") {
        setPlayError(m.info);
        setPlaying(false);
        if (m.info === 100) void reportUnplayable(item.id).catch(() => undefined);
        return;
      }
      if (m.event === "infoDelivery" && info) {
        if (info.currentTime != null) tick(info.currentTime, info.duration || cur.current.dur);
        if (info.duration) { cur.current.dur = info.duration; setDur(info.duration); }
        if (info.volume != null) setVolumeState(Math.round(info.volume));
        if (info.muted != null) setMuted(info.muted);
        if (info.playbackRate != null) setRateState(info.playbackRate);
        if (info.playerState != null) {
          setPlaying(info.playerState === 1);
          if (info.playerState === 2) flush(true);
          if (info.playerState === 0) ended();
        }
      }
    };
    window.addEventListener("message", onMsg);
    pip?.addEventListener("message", onMsg);
    return () => { window.removeEventListener("message", onMsg); pip?.removeEventListener("message", onMsg); };
  }, [item, tick, flush, ended, pip]);

  useEffect(() => {
    if (!item) return;
    const onHide = () => flush(true);
    window.addEventListener("pagehide", onHide);
    return () => window.removeEventListener("pagehide", onHide);
  }, [item, flush]);

  // Descrição completa / notas do episódio, lidas na hora (não vão para o banco).
  useEffect(() => {
    if (!item) return;
    const ctrl = new AbortController();
    fetch(`/api/view/${encodeURIComponent(item.id)}?part=text`, { signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((v: { texto?: string } | null) => { if (v?.texto) setDesc(v.texto); })
      .catch(() => { /* fica o resumo salvo */ });
    return () => ctrl.abort();
  }, [item]);

  // ---------- Media Session: teclas de mídia, tela de bloqueio, centro de controle e painel de mídia do navegador ----------
  useEffect(() => {
    if (!item || !("mediaSession" in navigator)) return;
    const ms = navigator.mediaSession;
    const art = coverOf(item);
    ms.metadata = new MediaMetadata({ title: item.title, artist: item.sourceTitle, album: KIND_LABEL[item.kind], artwork: art ? [{ src: art, sizes: "512x512" }] : [] });
    const c = () => ctlRef.current;
    const set = (a: MediaSessionAction, h: MediaSessionActionHandler | null) => { try { ms.setActionHandler(a, h); } catch { /* ação não suportada */ } };
    set("play", () => { if (!c().playing) c().toggle(); });
    set("pause", () => { if (c().playing) c().toggle(); });
    set("stop", () => { if (c().playing) c().toggle(); });
    set("seekbackward", (d) => c().seekBy(-(d.seekOffset ?? 10)));
    set("seekforward", (d) => c().seekBy(d.seekOffset ?? 10));
    set("seekto", (d) => { if (d.seekTime != null) c().seekTo(d.seekTime); });
    set("nexttrack", nextRef.current.next ? () => playNext() : null);
    set("previoustrack", () => {
      if (cur.current.sec > 5 || history.current.length === 0) { c().seekTo(0); return; }
      const p = history.current.pop();
      if (p) { flush(true); begin(p); }
    });
    return () => {
      for (const a of ["play", "pause", "stop", "seekbackward", "seekforward", "seekto", "nexttrack", "previoustrack"] as const) set(a, null);
      ms.metadata = null;
      ms.playbackState = "none";
    };
  }, [item, playNext, flush, begin]);
  useEffect(() => { if (item && "mediaSession" in navigator) navigator.mediaSession.playbackState = playing ? "playing" : "paused"; }, [item, playing]);
  useEffect(() => {
    if (!item || !("mediaSession" in navigator) || !dur || time > dur) return;
    try { navigator.mediaSession.setPositionState({ duration: dur, position: time, playbackRate: rate || 1 }); } catch { /* valores fora do limite */ }
  }, [item, time, dur, rate]);
  // Próximo só aparece nos controles do sistema se houver o que tocar.
  useEffect(() => {
    if (!item || !("mediaSession" in navigator)) return;
    try { navigator.mediaSession.setActionHandler("nexttrack", nextItem ? () => playNext() : null); } catch { /* sem suporte */ }
  }, [item, nextItem, playNext]);

  // ---------- atalhos ----------
  useEffect(() => {
    if (!item) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t?.closest("input:not([type=range]),textarea,select,[contenteditable=true],[role=tablist],[data-dock-handle]")) return;
      if (t?.closest("[role=dialog][data-reader]")) return;
      const isBtn = !!t?.closest("button,a,summary");
      const k = e.key.toLowerCase();
      const c = ctlRef.current;
      if (e.key === "Escape") { if (mode === "full") { setMode("mini"); e.preventDefault(); } return; }
      if (t?.closest("[role=slider],input[type=range]") && (k === "arrowleft" || k === "arrowright")) return;
      if ((k === " " && !isBtn) || k === "k") { if (k === " " && isBtn) return; c.toggle(); e.preventDefault(); }
      else if (k === "j" || k === "arrowleft") { c.seekBy(-10); e.preventDefault(); }
      else if (k === "l" || k === "arrowright") { c.seekBy(10); e.preventDefault(); }
      else if (k === "m") { c.toggleMute(); e.preventDefault(); }
      else if (k === "n") { playNext(); e.preventDefault(); }
      else if (k === "i") { setMode((x) => (x === "full" ? "mini" : "full")); e.preventDefault(); }
      else if (k === "f" && mode === "full" && stage.current) { void stage.current.requestFullscreen?.(); e.preventDefault(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [item, mode, playNext]);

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
  const prev = () => {
    if (cur.current.sec > 5 || history.current.length === 0) { seekTo(0); return; }
    const p = history.current.pop();
    if (p) { flush(true); begin(p); }
  };

  // ---------- janelinha flutuante (Document Picture-in-Picture, só Chromium) ----------
  const openPip = async () => {
    const api = docPip();
    if (!api || !item) return;
    try {
      const w = await api.requestWindow(item.embedId ? { width: 480, height: 270 } : { width: 380, height: 250 });
      for (const sheet of Array.from(document.styleSheets)) {
        try {
          const st = w.document.createElement("style");
          st.textContent = Array.from(sheet.cssRules).map((r) => r.cssText).join("\n");
          w.document.head.append(st);
        } catch {
          if (sheet.href) { const l = w.document.createElement("link"); l.rel = "stylesheet"; l.href = sheet.href; w.document.head.append(l); }
        }
      }
      w.document.documentElement.className = document.documentElement.className;
      w.document.body.className = document.body.className;
      w.document.body.style.margin = "0";
      w.addEventListener("pagehide", () => { setStart(Math.floor(cur.current.sec)); setPlaying(false); setPip(null); });
      setStart(Math.floor(cur.current.sec));
      setPlaying(false);
      setPip(w);
      setMode("mini");
    } catch { /* o navegador recusou: nada a fazer */ }
  };
  const errorPanel = item ? (
    <div role="alert" className="grid size-full place-items-center bg-black p-4 text-center text-white">
      <div className="max-w-md">
        <p className="text-base font-bold md:text-lg">Este vídeo não toca aqui</p>
        <p className="mt-1 text-sm text-white/70">{playError === 100 ? "Ele é privado, é só para membros do canal ou foi removido." : "O dono do vídeo não deixa tocá-lo fora do YouTube."}</p>
        <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
          <a href={item.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center rounded-full bg-white px-4 text-sm font-semibold text-black">Abrir no YouTube</a>
          {nextItem && <button type="button" onClick={playNext} className="inline-flex min-h-10 items-center rounded-full border border-white/30 px-4 text-sm font-semibold hover:bg-white/10">Pular para o próximo</button>}
        </div>
      </div>
    </div>
  ) : null;
  const videoFrame = item?.embedId ? (
    <iframe
      ref={frame}
      key={`${item.id}-${pip ? "pip" : "page"}`}
      title={item.title}
      src={pip ? `/api/yt/${item.embedId}?start=${start}` : `https://www.youtube-nocookie.com/embed/${item.embedId}?autoplay=1&rel=0&playsinline=1&enablejsapi=1&start=${start}`}
      allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
      allowFullScreen
      onLoad={() => frame.current?.contentWindow?.postMessage(JSON.stringify({ event: "listening", id: 1, channel: "widget" }), "*")}
      className="size-full border-0"
    />
  ) : null;
  const closePip = () => { setStart(Math.floor(cur.current.sec)); setPlaying(false); try { pip?.close(); } catch { /* já fechada */ } setPip(null); };

  // ---------- arrastar e encaixar o mini ----------
  const drag = useRef<{ x: number; y: number; box: DOMRect; moved: boolean } | null>(null);
  const onDown = (e: React.PointerEvent) => {
    if (e.button !== 0 || !wrap.current) return;
    drag.current = { x: e.clientX, y: e.clientY, box: wrap.current.getBoundingClientRect(), moved: false };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    const el = wrap.current;
    if (!d || !el) return;
    let dx = e.clientX - d.x;
    let dy = e.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) < 4) return;
    if (!d.moved) { d.moved = true; setDragging(true); }
    dx = Math.min(Math.max(dx, -d.box.left), window.innerWidth - d.box.right);
    dy = Math.min(Math.max(dy, -d.box.top), window.innerHeight - d.box.bottom);
    el.style.transition = "none";
    el.style.transform = `translate(${dx}px, ${dy}px)`;
  };
  const onUp = (e: React.PointerEvent) => {
    const d = drag.current;
    const el = wrap.current;
    drag.current = null;
    if (!d || !el || !d.moved) { setDragging(false); return; }
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    const cx = Math.min(Math.max(dx, -d.box.left), window.innerWidth - d.box.right);
    const cy = Math.min(Math.max(dy, -d.box.top), window.innerHeight - d.box.bottom);
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const a = nearestAnchor({ x: d.box.left + cx, y: d.box.top + cy, w: d.box.width, h: d.box.height }, vw, vh);
    const from = anchorBox(dock.anchor, vw, vh, d.box.width, d.box.height);
    const to = anchorBox(a, vw, vh, d.box.width, d.box.height);
    // Mostra onde soltou e desliza até o encaixe.
    el.style.transform = `translate(${from.x + cx - to.x}px, ${from.y + cy - to.y}px)`;
    saveDock({ ...dock, anchor: a });
    setDragging(false);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      el.style.transition = "transform .28s cubic-bezier(.32,.94,.6,1)";
      el.style.transform = "";
    }));
  };
  const onHandleKey = (e: React.KeyboardEvent) => {
    const m: Record<string, "left" | "right" | "up" | "down"> = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down" };
    const dir = m[e.key];
    if (dir) { e.preventDefault(); saveDock({ ...dock, anchor: stepAnchor(dock.anchor, dir) }); }
  };

  const full = mode === "full";
  const size = small ? "s" : dock.size;
  const art = item ? coverOf(item) : null;
  const step: 10 | 15 = isAudio ? 15 : 10;
  const sameLabel = item?.kind === "podcast" ? "Do programa" : "Da fonte";
  const descText = desc && desc.length > (item?.summary?.length ?? 0) ? desc : item?.summary ?? "";
  const resumeShown = resume != null && resume > 0 && time <= resume + 3;

  const miniActions = item && (
    <div className="flex flex-wrap items-center gap-1.5 px-2 pb-2">
      <button type="button" onClick={() => react(1)} aria-label="Gostei" aria-pressed={liked === 1} className={`${btn} !size-9 ${liked === 1 ? btnOn : ""}`}><Ico d={D.up1} fill={liked === 1} size={16} /></button>
      <button type="button" onClick={() => react(-1)} aria-label="Não quero ver algo assim" aria-pressed={liked === -1} className={`${btn} !size-9 ${liked === -1 ? btnOn : ""}`}><Ico d={D.down1} fill={liked === -1} size={16} /></button>
      <button type="button" onClick={toggleSave} aria-label={saved ? "Remover dos salvos" : "Salvar"} aria-pressed={saved} className={`${btn} !size-9 ${saved ? btnOn : ""}`}><Ico d={D.save} fill={saved} size={16} /></button>
      <QueueButton id={item.id} className={`${btn} !size-9 aria-pressed:!border-ac2 aria-pressed:!text-ac2`} size={16} />
      <CopyLink url={item.url} label={false} className={`${btn} !size-9`} />
      <a href={item.url} target="_blank" rel="noopener noreferrer" aria-label="Abrir na fonte" title="Abrir na fonte" className={`${btn} !size-9`}><Ico d={D.ext} size={16} /></a>
      <button type="button" onClick={() => setQueueOpen(!queueOpen)} aria-expanded={queueOpen} aria-label="A seguir" title="A seguir" className={`${btn} !size-9 ${queueOpen ? btnOn : ""}`}><Ico d={D.list} size={16} /></button>
      {isAudio || isVideo ? <SpeedButton ctl={ctl} className={`${btn} !size-9 !w-auto px-2 text-[11px]`} /> : null}
      {pipOk && <button type="button" onClick={() => void openPip()} aria-label="Abrir mini-player flutuante" title="Mini-player flutuante" className={`${btn} !size-9`}><Ico d={D.pip} size={16} /></button>}
    </div>
  );

  return (
    <PlayerCtx.Provider value={{ open }}>
      {children}
      {item && full && (
        <div aria-hidden data-vt-bg="" className="fixed inset-0 z-[39] overflow-hidden bg-[#0b0a09]">
          <div className="absolute inset-[-12%] scale-110 opacity-50 blur-3xl saturate-150"><Art item={item} src={art} /></div>
          <div className="absolute inset-0 bg-black/60" />
        </div>
      )}
      {item && (
        /* Uma só árvore nos dois modos: o vídeo/áudio continua tocando ao minimizar e ao navegar. */
        <div
          ref={wrap}
          data-vt=""
          data-a={full ? undefined : dock.anchor}
          style={full ? undefined : ({ "--mw": `${WIDTH[size]}px` } as React.CSSProperties)}
          className={full ? "stage-page theater theater-in fixed inset-0 z-40 overflow-y-auto" : `mini-dock theater ${dragging ? "dragging" : ""} ${pip ? "pip-hidden" : ""}`}
          role={full ? "dialog" : "region"}
          aria-label={full ? "Player" : "Mini-player"}
        >
          <div className={full ? "relative mx-auto grid w-full max-w-[1520px] gap-x-8 px-4 pb-16 md:px-8 lg:grid-cols-[minmax(0,1fr)_25rem] xl:grid-cols-[minmax(0,1fr)_27rem]" : "mini-card overflow-hidden rounded-2xl border border-ln bg-bg2 shadow-[0_24px_60px_-20px_rgb(0_0_0/.65)]"}>
            {full && (
              <div className="flex min-h-14 items-center gap-2 pt-2 lg:col-span-2">
                <button aria-label="Minimizar player" onClick={() => setMode("mini")} className={btn}><Ico d={D.down} /></button>
                <div className="flex-1 text-center font-mono text-[11px] uppercase tracking-wider text-mu">Tocando agora · {KIND_LABEL[item.kind]}</div>
                <span className="hidden font-mono text-[11px] text-mu xl:block" aria-hidden>Espaço pausa · J/L ±10 s · M mudo · N próximo · I minimiza{isVideo ? " · F tela cheia" : ""}</span>
                {pipOk && <button aria-label="Abrir mini-player flutuante" title="Mini-player flutuante" onClick={() => void openPip()} className={btn}><Ico d={D.pip} size={18} /></button>}
                {isVideo && <button aria-label="Tela cheia" title="Tela cheia (F)" onClick={() => void stage.current?.requestFullscreen?.()} className={btn}><Ico d={D.fs} size={18} /></button>}
                <button aria-label="Fechar player" onClick={close} className={btn}><Ico d={D.x} size={18} /></button>
              </div>
            )}

            {!full && (
              <div className="flex items-center gap-1 border-b border-ln/60 pl-1 pr-1">
                <button type="button" data-dock-handle onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onKeyDown={onHandleKey} aria-label="Mover mini-player (arraste, ou use as setas para trocar de canto)" title="Arraste para mover" className="flex h-8 flex-1 cursor-grab touch-none items-center justify-center rounded-lg text-mu hover:bg-sf2 hover:text-tx active:cursor-grabbing">
                  <Ico d={D.grip} size={18} />
                </button>
                {!small && <button type="button" onClick={() => saveDock({ ...dock, size: nextSize(dock.size) })} aria-label={`Tamanho do mini-player: ${dock.size === "s" ? "compacto" : dock.size === "m" ? "médio" : "grande"}. Trocar`} title="Trocar tamanho" className="grid size-8 place-items-center rounded-lg text-mu hover:bg-sf2 hover:text-tx"><Ico d={D.size} size={16} /></button>}
                {pipOk && <button type="button" onClick={() => void openPip()} aria-label="Abrir mini-player flutuante" title="Mini-player flutuante" className="grid size-8 place-items-center rounded-lg text-mu hover:bg-sf2 hover:text-tx"><Ico d={D.pip} size={16} /></button>}
                <button type="button" onClick={() => setMode("full")} aria-label="Expandir" title="Expandir" className="grid size-8 place-items-center rounded-lg text-mu hover:bg-sf2 hover:text-tx"><Ico d={D.up} size={16} /></button>
                <button type="button" onClick={close} aria-label="Fechar player" title="Fechar" className="grid size-8 place-items-center rounded-lg text-mu hover:bg-sf2 hover:text-tx"><Ico d={D.x} size={16} /></button>
              </div>
            )}

            <div ref={stage} className={full ? (isVideo ? "sticky top-0 z-10 -mx-4 md:-mx-8 lg:static lg:mx-0 lg:col-start-1" : "lg:col-start-1") : ""}>
              {isVideo && (
                <div className={`relative aspect-video overflow-hidden bg-black ${full ? "lg:rounded-2xl lg:shadow-[0_30px_80px_-30px_rgb(0_0_0/.9)] lg:ring-1 lg:ring-white/10" : ""}`}>
                  {pip ? (
                    <div className="grid size-full place-items-center p-4 text-center text-sm text-white/70">Tocando na janela flutuante. Feche-a para o vídeo voltar para cá.</div>
                  ) : playError != null ? errorPanel : (
                    <>
                      {videoFrame}
                      {!ready && item.embedId && (
                        <div aria-hidden className="pointer-events-none absolute inset-0 grid place-items-center bg-black">
                          <div className="absolute inset-0 opacity-40"><Art item={item} src={art} /></div>
                          <span className="relative size-9 animate-spin rounded-full border-2 border-white/25 border-t-white" />
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}
              {isAudio && (
                <audio
                  ref={audio}
                  key={item.id}
                  src={item.mediaUrl!}
                  autoPlay
                  preload="metadata"
                  className="hidden"
                  onLoadedMetadata={(e) => {
                    const a = e.currentTarget;
                    cur.current.dur = a.duration || cur.current.dur;
                    if (a.duration) setDur(a.duration);
                    a.playbackRate = rate;
                    a.volume = volume / 100;
                    a.muted = muted;
                    if (start > 0 && start < a.duration - 10) a.currentTime = start;
                  }}
                  onTimeUpdate={(e) => tick(e.currentTarget.currentTime, e.currentTarget.duration)}
                  onPlay={() => setPlaying(true)}
                  onPause={() => { setPlaying(false); flush(true); }}
                  onEnded={() => { setPlaying(false); ended(); }}
                />
              )}
              {full && isAudio && (
                <div className="flex flex-col items-center gap-6 pt-4 md:flex-row md:items-end md:gap-8">
                  <div className="aspect-square w-64 shrink-0 overflow-hidden rounded-3xl bg-sf2 text-5xl shadow-[0_30px_80px_-30px_rgb(0_0_0/.9)] ring-1 ring-white/10 md:w-72"><Art item={item} /></div>
                  <div className="w-full min-w-0 flex-1 space-y-4 pb-1">
                    <Scrubber ctl={ctl} label="Posição do episódio" />
                    <Transport ctl={ctl} step={15} big onPrev={prev} onNext={nextItem ? playNext : null} />
                    <div className="flex flex-wrap items-center justify-center gap-3 md:justify-between">
                      <SpeedButton ctl={ctl} />
                      <VolumeControl ctl={ctl} />
                    </div>
                  </div>
                </div>
              )}
            </div>

            {!full && (
              <>
                {isAudio || size === "s" ? null : null}
                {size === "s" ? (
                  <div className="h-0.5 bg-sf2" aria-hidden><div className="h-full bg-ac transition-[width] duration-500" style={{ width: `${dur ? Math.min(100, (time / dur) * 100) : 0}%` }} /></div>
                ) : (
                  <Scrubber ctl={ctl} showTime={size === "l"} className="px-3 pt-1" label="Posição" />
                )}
                <div className="flex items-center gap-2.5 p-2">
                  {isAudio && <button type="button" onClick={() => setMode("full")} aria-label="Abrir player em tela cheia" className={`${size === "l" ? "size-16" : "size-12"} shrink-0 overflow-hidden rounded-xl bg-sf2 text-lg`}><Art item={item} /></button>}
                  <button type="button" onClick={() => setMode("full")} className="min-w-0 flex-1 text-left">
                    <span className="block truncate text-sm font-semibold">{item.title}</span>
                    <span className="block truncate text-xs text-mu">{item.sourceTitle}{size !== "s" && dur ? ` · ${fmtTime(time)} / ${fmtTime(dur)}` : ""}</span>
                  </button>
                  {size === "s" && (
                    <>
                      <button type="button" onClick={ctl.toggle} aria-label={playing ? "Pausar" : "Tocar"} className="grid size-10 shrink-0 place-items-center rounded-full bg-tx text-bg"><Ico d={playing ? D.pause : D.play} fill size={18} /></button>
                      {nextItem && <button type="button" onClick={playNext} aria-label="Próximo da fila" className="grid size-9 shrink-0 place-items-center rounded-full text-tx hover:bg-sf2"><Ico d={D.next} size={16} /></button>}
                      <button type="button" onClick={() => setMore(!more)} aria-expanded={more} aria-label="Mais controles" className={`grid size-9 shrink-0 place-items-center rounded-full text-mu hover:bg-sf2 ${more ? "bg-sf2" : ""}`}><Ico d={D.more} size={18} /></button>
                    </>
                  )}
                </div>
                {size !== "s" && (
                  <div className="flex items-center justify-between gap-2 px-2 pb-2">
                    <Transport ctl={ctl} step={step} size={size === "l" ? 20 : 18} onPrev={size === "l" ? prev : undefined} onNext={nextItem ? playNext : null} />
                    {size === "l" && <VolumeControl ctl={ctl} />}
                    {size === "m" && <button type="button" onClick={() => setMore(!more)} aria-expanded={more} aria-label="Mais controles" className={`grid size-9 place-items-center rounded-full text-mu hover:bg-sf2 ${more ? "bg-sf2" : ""}`}><Ico d={D.more} size={18} /></button>}
                  </div>
                )}
                {size === "s" && more && (
                  <div className="border-t border-ln/60 pt-2">
                    <Transport ctl={ctl} step={step} size={18} onPrev={prev} onNext={nextItem ? playNext : null} />
                    <div className="mt-1 px-3"><Scrubber ctl={ctl} label="Posição" /></div>
                    <div className="flex justify-center py-1"><VolumeControl ctl={ctl} /></div>
                  </div>
                )}
                {(size === "l" || more) && miniActions}
                {queueOpen && (
                  <ul aria-label="A seguir" className="max-h-44 space-y-0.5 overflow-y-auto border-t border-ln/60 p-2">
                    {queue.items.filter((x) => x.id !== item.id).length === 0 && <li className="px-2 py-1 text-xs text-mu">A fila Ver depois está vazia.</li>}
                    {queue.items.filter((x) => x.id !== item.id).slice(0, 8).map((x) => (
                      <li key={x.id}><button type="button" onClick={() => { flush(true); open(x); setMode("mini"); }} className="flex w-full items-center gap-2 rounded-lg p-1 text-left hover:bg-sf2"><span className="aspect-video w-14 shrink-0 overflow-hidden rounded bg-sf2 text-[10px]"><Art item={x} /></span><span className="line-clamp-2 text-xs font-medium">{x.title}</span></button></li>
                    ))}
                  </ul>
                )}
              </>
            )}

            {full && (
              <div className="min-w-0 pt-5 lg:col-start-1">
                {resumeShown && (
                  <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-ln bg-sf2 px-4 py-2.5 text-sm">
                    <span>Continuando de <b className="font-mono">{fmtTime(resume!)}</b>{dur ? ` (${Math.round((resume! / dur) * 100)}%)` : ""}</span>
                    <button type="button" onClick={() => { seekTo(0); setResume(null); }} className="font-semibold text-ac2 underline underline-offset-2">Recomeçar</button>
                  </div>
                )}
                <p className="font-mono text-[11px] uppercase tracking-wider text-mu">{item.sourceTitle}</p>
                <h2 className="mt-1 text-2xl font-semibold leading-tight tracking-tight md:text-[2rem]">{item.title}</h2>
                <div className="mt-4 flex items-center gap-3">
                  <span className="size-11 shrink-0 overflow-hidden rounded-full bg-sf2 text-sm"><Art item={item} src={null} /></span>
                  <div className="min-w-0 text-sm">
                    <p className="truncate font-semibold">{item.sourceTitle}</p>
                    <p className="text-mu">{new Date(item.publishedAt).toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric" })}{item.durationSec ? ` · ${fmtTime(item.durationSec)}` : ""}</p>
                  </div>
                </div>
                <div className="mt-5">
                  <ActionBar
                    item={item} liked={liked} saved={saved} onLike={react} onSave={toggleSave}
                    extra={<>
                      {(isAudio || isVideo) && <SpeedButton ctl={ctl} />}
                      {nextItem && <button type="button" onClick={playNext} className={pill}>Próximo da fila <Ico d={D.next} size={16} /></button>}
                      {item.kind === "podcast" && <a href={`https://open.spotify.com/search/${encodeURIComponent(`${item.sourceTitle} ${item.title}`)}`} target="_blank" rel="noopener noreferrer" className={pill}>Procurar no Spotify</a>}
                    </>}
                  />
                </div>
                {queue.items.length > 0 && (
                  <label className="mt-4 flex min-h-8 items-center gap-2 text-sm text-mu">
                    <input type="checkbox" checked={autoNext} onChange={toggleAuto} className="size-4 accent-[var(--ac)]" />
                    Tocar o próximo da fila ao terminar ({queue.items.length} em Ver depois)
                  </label>
                )}
                <div className="mt-6 rounded-2xl border border-ln bg-white/[.04] p-5">
                  <h3 className="mb-3 font-mono text-[11px] uppercase tracking-wider text-mu">{item.kind === "podcast" ? "Notas do episódio" : "Descrição"}</h3>
                  {descText ? <Description text={descText} onSeek={ctl.seekTo} /> : <p className="text-sm text-mu">Esta fonte não mandou descrição. <a href={item.url} target="_blank" rel="noopener noreferrer" className="font-semibold text-ac2 underline">Abrir no original</a>.</p>}
                </div>
              </div>
            )}

            {full && (
              <SidePanel
                item={item}
                queue={queue.items}
                sameLabel={sameLabel}
                onPick={(x) => open(x)}
                className="mt-8 min-w-0 lg:col-start-2 lg:row-span-2 lg:row-start-2 lg:mt-5 lg:sticky lg:top-4 lg:self-start"
              />
            )}
          </div>
        </div>
      )}
      {item && pip && item.embedId && createPortal(
        /* Vídeo: a janela é só o vídeo, sempre em 16:9 (encolhe até o limite do navegador, sem cortar). Controles aparecem ao passar o mouse. */
        <div className="theater group/pip grid h-screen w-screen place-items-center overflow-hidden bg-black text-white">
          <div className="@container relative" style={{ width: "min(100vw, calc(100vh * 16 / 9))", aspectRatio: "16 / 9" }}>
            <div className="absolute inset-0">{playError != null ? errorPanel : videoFrame}</div>
            <button type="button" onClick={ctl.toggle} aria-label={playing ? "Pausar" : "Tocar"} className={`absolute inset-0 z-10 cursor-pointer bg-transparent ${playing ? "" : "pointer-events-none"}`} />
            <div className="pointer-events-none absolute inset-x-0 top-0 z-20 bg-gradient-to-b from-black/75 to-transparent px-3 pb-6 pt-2 opacity-0 transition-opacity group-hover/pip:opacity-100">
              <p className="line-clamp-1 text-xs font-semibold">{item.title}</p>
            </div>
            <div className={`absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/85 via-black/50 to-transparent px-2 pb-1.5 pt-8 transition-opacity focus-within:opacity-100 group-hover/pip:opacity-100 ${playing ? "opacity-0" : "opacity-100"}`}>
              <Scrubber ctl={ctl} label="Posição" showTime={false} className="px-1" />
              <div className="mt-0.5 flex items-center gap-0.5">
                <button type="button" onClick={prev} aria-label="Anterior" className={`${pipBtn} @max-xs:hidden`}><Ico d={D.prev} size={16} /></button>
                <button type="button" onClick={() => ctl.seekBy(-10)} aria-label="Voltar 10 segundos" className={pipBtn}><Ico d={D.back} size={18} /></button>
                <button type="button" onClick={ctl.toggle} aria-label={playing ? "Pausar" : "Tocar"} className={`${pipBtn} !bg-white !text-black hover:!bg-white/90`}><Ico d={playing ? D.pause : D.play} fill size={16} /></button>
                <button type="button" onClick={() => ctl.seekBy(10)} aria-label="Avançar 10 segundos" className={pipBtn}><Ico d={D.fwd} size={18} /></button>
                {nextItem && <button type="button" onClick={playNext} aria-label="Próximo da fila" className={`${pipBtn} @max-xs:hidden`}><Ico d={D.next} size={16} /></button>}
                <span className="ml-auto flex items-center gap-0.5">
                  <SpeedButton ctl={ctl} className={`${pipBtn} !w-auto px-2 text-[11px] @max-sm:hidden`} />
                  <button type="button" onClick={() => react(1)} aria-label="Gostei" aria-pressed={liked === 1} className={`${pipBtn} @max-sm:hidden`}><Ico d={D.up1} fill={liked === 1} size={16} /></button>
                  <button type="button" onClick={toggleSave} aria-label={saved ? "Remover dos salvos" : "Salvar"} aria-pressed={saved} className={`${pipBtn} @max-sm:hidden`}><Ico d={D.save} fill={saved} size={16} /></button>
                  <button type="button" onClick={closePip} aria-label="Voltar ao Pulse" title="Voltar ao Pulse" className={pipBtn}><Ico d={D.up} size={16} /></button>
                </span>
              </div>
            </div>
          </div>
        </div>,
        pip.document.body,
      )}
      {item && pip && !item.embedId && createPortal(
        <div className="theater flex min-h-screen flex-col gap-3 bg-bg p-3">
          <div className="flex items-center gap-3">
            <span className="size-16 shrink-0 overflow-hidden rounded-xl bg-sf2 text-lg"><Art item={item} /></span>
            <div className="min-w-0 flex-1"><p className="line-clamp-2 text-sm font-semibold leading-tight">{item.title}</p><p className="truncate text-xs text-mu">{item.sourceTitle}</p></div>
          </div>
          <Scrubber ctl={ctl} label="Posição" />
          <Transport ctl={ctl} step={10} size={18} onPrev={prev} onNext={nextItem ? playNext : null} />
          <div className="flex items-center justify-center gap-2">
            <button type="button" onClick={() => react(1)} aria-label="Gostei" aria-pressed={liked === 1} className={`${btn} !size-9 ${liked === 1 ? btnOn : ""}`}><Ico d={D.up1} fill={liked === 1} size={16} /></button>
            <button type="button" onClick={toggleSave} aria-label={saved ? "Remover dos salvos" : "Salvar"} aria-pressed={saved} className={`${btn} !size-9 ${saved ? btnOn : ""}`}><Ico d={D.save} fill={saved} size={16} /></button>
            <SpeedButton ctl={ctl} className={`${btn} !size-9 !w-auto px-2 text-[11px]`} />
            <button type="button" onClick={closePip} aria-label="Voltar ao mini-player" className={`${btn} !size-9`}><Ico d={D.up} size={16} /></button>
          </div>
        </div>,
        pip.document.body,
      )}
      {reading && <Reader key={reading.id} item={reading} onClose={() => setReading(null)} onOpen={(x) => open(x)} />}
    </PlayerCtx.Provider>
  );
}


