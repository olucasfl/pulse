"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { QueueButton } from "@/components/queue";
import { coverColors } from "@/lib/cover";
import { chapters as findChapters, cleanDescription, fmtTime, paragraphs, safeHref, segments } from "@/lib/view-format";
import type { FeedEntry } from "@/lib/types";

/** Estado e comandos de reprodução: um só, usado pelo player expandido, pelo mini, pela janelinha flutuante e pela Media Session. */
export interface Ctl {
  playing: boolean;
  time: number;
  dur: number;
  rate: number;
  volume: number;
  muted: boolean;
  toggle: () => void;
  seekBy: (d: number) => void;
  seekTo: (s: number) => void;
  setRate: (r: number) => void;
  setVolume: (v: number) => void;
  toggleMute: () => void;
}

export const Ico = ({ d, fill = false, size = 20 }: { d: string; fill?: boolean; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill={fill ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>
);
export const D = {
  down: "M6 9l6 6 6-6", up: "M6 15l6-6 6 6", x: "M6 6l12 12M18 6L6 18",
  up1: "M7 11v9H4v-9zM7 11l4-7a2 2 0 0 1 2 2v4h6a2 2 0 0 1 2 2.3l-1.2 6A2 2 0 0 1 17.8 20H7",
  down1: "M7 13V4H4v9zM7 13l4 7a2 2 0 0 0 2-2v-4h6a2 2 0 0 0 2-2.3l-1.2-6A2 2 0 0 0 17.8 4H7",
  save: "M6 4h12v17l-6-4-6 4z", ext: "M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5",
  play: "M8 5v14l11-7z", pause: "M8 5h3v14H8zM13 5h3v14h-3z",
  next: "M6 5v14l9-7zM18 5v14", prev: "M18 5v14M18 5L9 12l9 7z",
  back: "M3 12a9 9 0 1 0 3-6.7M3 4v5h5", fwd: "M21 12a9 9 0 1 1-3-6.7M21 4v5h-5",
  copy: "M9 9h10v11H9zM5 15V4h10", link: "M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1",
  vol: "M4 9v6h4l5 4V5L8 9zM16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12", mute: "M4 9v6h4l5 4V5L8 9zM17 9l5 6M22 9l-5 6",
  pip: "M3 5h18v14H3zM12 12h7v5h-7z", list: "M4 6h12M4 12h12M4 18h8M19 15v6M16 18h6", more: "M5 12h.01M12 12h.01M19 12h.01",
  size: "M4 14v6h6M20 10V4h-6M4 20l7-7M20 4l-7 7", grip: "M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01",
  fs: "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5", text: "M4 19l5-14 5 14M6 14h6M16 19l3-8 3 8M17 17h4",
};

export const btn = "grid size-11 shrink-0 place-items-center rounded-xl border border-ln text-mu transition-[background,color,transform] hover:bg-sf2 hover:text-tx active:scale-90";
export const btnOn = "!border-ac2 bg-sf2 !text-ac2";
export const pill = "inline-flex min-h-11 items-center gap-2 rounded-xl border border-ln px-3.5 text-sm font-semibold text-mu transition-[background,color,transform] hover:bg-sf2 hover:text-tx active:scale-95";

export const coverOf = (i: FeedEntry): string | null => i.imageUrl ?? (i.embedId ? `https://i.ytimg.com/vi/${i.embedId}/hqdefault.jpg` : null);

/** Capa com plano B: se a imagem falhar (ou não existir), a inicial da fonte numa cor chapada. */
export function Art({ item, className = "", src }: { item: FeedEntry; className?: string; src?: string | null }) {
  const url = src === undefined ? coverOf(item) : src;
  const [bad, setBad] = useState<string | null>(null);
  if (url && bad !== url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setBad(url)} className={`size-full object-cover ${className}`} />;
  }
  const { bg, fg } = coverColors(item.sourceTitle || item.title);
  return (
    <span aria-hidden className={`grid size-full select-none place-items-center overflow-hidden font-semibold ${className}`} style={{ background: bg, color: fg }}>
      <span className="text-[2.2em] leading-none opacity-80">{(item.sourceTitle || item.title).trim().charAt(0).toUpperCase()}</span>
    </span>
  );
}

// ---------- reprodução ----------

export const RATES = [0.75, 1, 1.25, 1.5, 1.75, 2];
export const rateLabel = (r: number) => `${String(r).replace(".", ",")}x`;

export function SpeedButton({ ctl, className = pill }: { ctl: Ctl; className?: string }) {
  const next = () => {
    const i = RATES.findIndex((r) => Math.abs(r - ctl.rate) < 0.01);
    ctl.setRate(RATES[(i + 1) % RATES.length]);
  };
  return <button type="button" onClick={next} aria-label={`Velocidade ${rateLabel(ctl.rate)}. Trocar`} title="Velocidade" className={`${className} font-mono`}>{rateLabel(ctl.rate)}</button>;
}

/** Barra de progresso clicável e arrastável (input range: setas do teclado ajustam de 5 em 5 s). */
export function Scrubber({ ctl, className = "", showTime = true, label = "Posição" }: { ctl: Ctl; className?: string; showTime?: boolean; label?: string }) {
  const [drag, setDrag] = useState<number | null>(null);
  const dur = ctl.dur || 0;
  const value = drag ?? ctl.time;
  const pct = dur ? Math.min(100, (value / dur) * 100) : 0;
  return (
    <div className={`flex items-center gap-3 ${className}`}>
      {showTime && <span className="w-12 text-right font-mono text-[11px] tabular-nums text-mu">{fmtTime(value)}</span>}
      <input
        type="range" min={0} max={dur || 1} step={1} value={Math.min(value, dur || 1)} disabled={!dur}
        aria-label={label} aria-valuetext={`${fmtTime(value)} de ${fmtTime(dur)}`}
        onChange={(e) => setDrag(Number(e.target.value))}
        onPointerUp={() => { if (drag != null) { ctl.seekTo(drag); setDrag(null); } }}
        onKeyUp={(e) => { if (drag != null && /Arrow|Home|End|Page/.test(e.key)) { ctl.seekTo(drag); setDrag(null); } }}
        onBlur={() => { if (drag != null) { ctl.seekTo(drag); setDrag(null); } }}
        className="scrub min-w-0 flex-1" style={{ "--p": `${pct}%` } as React.CSSProperties}
      />
      {showTime && <span className="w-12 font-mono text-[11px] tabular-nums text-mu">{dur ? fmtTime(dur) : "--:--"}</span>}
    </div>
  );
}

export function VolumeControl({ ctl, className = "" }: { ctl: Ctl; className?: string }) {
  return (
    <div className={`flex items-center gap-1 ${className}`}>
      <button type="button" onClick={ctl.toggleMute} aria-label={ctl.muted ? "Ativar o som" : "Silenciar"} aria-pressed={ctl.muted} className="grid size-9 place-items-center rounded-lg text-mu hover:bg-sf2 hover:text-tx"><Ico d={ctl.muted || ctl.volume === 0 ? D.mute : D.vol} size={18} /></button>
      <input type="range" min={0} max={100} value={ctl.muted ? 0 : ctl.volume} onChange={(e) => ctl.setVolume(Number(e.target.value))} aria-label="Volume" className="scrub w-20" style={{ "--p": `${ctl.muted ? 0 : ctl.volume}%` } as React.CSSProperties} />
    </div>
  );
}

/** Play/pause, voltar e avançar, anterior e próximo. `big` é o botão principal do podcast. */
export function Transport({ ctl, step = 10, onPrev, onNext, big = false, size = 20, className = "" }: { ctl: Ctl; step?: 10 | 15; onPrev?: () => void; onNext?: (() => void) | null; big?: boolean; size?: number; className?: string }) {
  const sm = "grid shrink-0 place-items-center rounded-full text-tx transition-[background,transform] hover:bg-sf2 active:scale-90";
  const dim = big ? "size-12" : "size-10";
  return (
    <div className={`flex items-center justify-center gap-1 ${className}`}>
      {onPrev && <button type="button" onClick={onPrev} aria-label="Anterior" className={`${sm} ${dim}`}><Ico d={D.prev} size={size} /></button>}
      <button type="button" onClick={() => ctl.seekBy(-step)} aria-label={`Voltar ${step} segundos`} className={`relative ${sm} ${dim}`}><Ico d={D.back} size={size + 2} /><span aria-hidden className="absolute font-mono text-[8px] font-bold">{step}</span></button>
      <button type="button" onClick={ctl.toggle} aria-label={ctl.playing ? "Pausar" : "Tocar"} className={`grid shrink-0 place-items-center rounded-full bg-tx text-bg transition-transform hover:scale-105 active:scale-90 ${big ? "size-16" : "size-11"}`}><Ico d={ctl.playing ? D.pause : D.play} fill size={big ? 28 : size} /></button>
      <button type="button" onClick={() => ctl.seekBy(step)} aria-label={`Avançar ${step} segundos`} className={`relative ${sm} ${dim}`}><Ico d={D.fwd} size={size + 2} /><span aria-hidden className="absolute font-mono text-[8px] font-bold">{step}</span></button>
      {onNext && <button type="button" onClick={onNext} aria-label="Próximo da fila" className={`${sm} ${dim}`}><Ico d={D.next} size={size} /></button>}
    </div>
  );
}

// ---------- ações ----------

const originLabel = (i: FeedEntry) => (i.kind === "video" ? "Abrir no YouTube" : i.kind === "podcast" ? "Abrir no site do podcast" : i.kind === "community" ? "Abrir a conversa" : "Abrir no original");

export function CopyLink({ url, className = pill, label = true }: { url: string; className?: string; label?: boolean }) {
  const [done, setDone] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(url); setDone(true); setTimeout(() => setDone(false), 1800); } catch { window.prompt("Copie o link:", url); }
  };
  return (
    <button type="button" onClick={() => void copy()} className={className} aria-label="Copiar link">
      <Ico d={done ? "M5 12.5l4.5 4.5L19 7.5" : D.link} size={18} />
      {label && <span aria-live="polite">{done ? "Link copiado" : "Copiar link"}</span>}
    </button>
  );
}

/** A mesma barra de ações para vídeo, podcast, notícia e conversa. */
export function ActionBar({ item, liked, saved, onLike, onSave, onOpenOriginal, extra }: { item: FeedEntry; liked: -1 | 0 | 1; saved: boolean; onLike: (v: -1 | 1) => void; onSave: () => void; onOpenOriginal?: () => void; extra?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Ações">
      <button type="button" onClick={() => onLike(1)} aria-label="Gostei" aria-pressed={liked === 1} className={`${pill} ${liked === 1 ? btnOn : ""}`}><Ico d={D.up1} fill={liked === 1} size={18} /><span>Gostei</span></button>
      <button type="button" onClick={() => onLike(-1)} aria-label="Não quero ver algo assim" aria-pressed={liked === -1} className={`${pill} ${liked === -1 ? btnOn : ""}`}><Ico d={D.down1} fill={liked === -1} size={18} /><span>Não curti</span></button>
      <button type="button" onClick={onSave} aria-label={saved ? "Remover dos salvos" : "Salvar"} aria-pressed={saved} className={`${pill} ${saved ? btnOn : ""}`}><Ico d={D.save} fill={saved} size={18} /><span>{saved ? "Salvo" : "Salvar"}</span></button>
      <QueueButton id={item.id} label className={`${pill} aria-pressed:!border-ac2 aria-pressed:bg-sf2 aria-pressed:!text-ac2`} />
      <CopyLink url={item.url} />
      {extra}
      <a href={item.url} target="_blank" rel="noopener noreferrer" onClick={onOpenOriginal} className={`${pill} ml-auto`}>{originLabel(item)} <Ico d={D.ext} size={16} /></a>
    </div>
  );
}

// ---------- descrição ----------

/** Texto de descrição que funciona: parágrafos, links, hashtags viram chips, minutagens fazem seek, "ver mais" animado. */
export function Description({ text, onSeek, lines = 6, className = "" }: { text: string; onSeek?: (s: number) => void; lines?: number; className?: string }) {
  const clean = cleanDescription(text);
  const box = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [full, setFull] = useState(0);
  const collapsed = lines * 24;
  useLayoutEffect(() => { if (box.current) setFull(box.current.scrollHeight); }, [clean]);
  if (!clean) return null;
  const long = full > collapsed + 8;
  const paras = paragraphs(clean);
  const chaps = findChapters(clean);
  return (
    <section aria-label="Descrição" className={className}>
      <div ref={box} className="overflow-hidden transition-[max-height] duration-300 ease-out" style={{ maxHeight: long && !open ? collapsed : full || undefined }}>
        <div className="space-y-3 text-[15px] leading-6 text-tx/90 [overflow-wrap:anywhere]">
          {paras.map((lines, pi) => (
            <p key={pi}>
              {lines.map((line, li) => (
                <span key={li} className="block">
                  {segments(line, !!onSeek).map((s, si) => {
                    if (s.t === "text") return s.v;
                    if (s.t === "tag") return <span key={si} className="mx-0.5 inline-block rounded-md bg-sf2 px-1.5 font-mono text-[13px] text-mu">{s.v}</span>;
                    if (s.t === "time") return <button key={si} type="button" onClick={() => onSeek?.(s.sec)} aria-label={`Ir para ${s.v}`} className="mx-0.5 rounded-md bg-sf2 px-1.5 font-mono text-[13px] font-semibold text-ac2 hover:underline">{s.v}</button>;
                    const href = safeHref(s.href);
                    return href ? <a key={si} href={href} target="_blank" rel="noopener noreferrer nofollow" className="text-ac2 underline decoration-ac2/40 underline-offset-2 hover:decoration-ac2">{s.v.replace(/^https?:\/\/(www\.)?/, "").slice(0, 60)}</a> : s.v;
                  })}
                </span>
              ))}
            </p>
          ))}
        </div>
        {chaps.length > 0 && <span className="sr-only">{chaps.length} capítulos com minutagem</span>}
      </div>
      {long && (
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="mt-2 inline-flex min-h-9 items-center gap-1 text-sm font-semibold text-mu hover:text-tx">
          {open ? "Ver menos" : "Ver mais"} <span className={`transition-transform ${open ? "rotate-180" : ""}`}><Ico d={D.down} size={16} /></span>
        </button>
      )}
    </section>
  );
}

// ---------- coluna lateral ----------

export interface RelatedData { related: FeedEntry[]; same: FeedEntry[] }
const relatedCache = new Map<string, RelatedData>();
const inflight = new Map<string, Promise<RelatedData>>();

function fetchRelated(id: string, fresh: boolean): Promise<RelatedData> {
  const hit = relatedCache.get(id);
  if (hit && !fresh) return Promise.resolve(hit);
  let p = inflight.get(id);
  if (!p) {
    p = fetch(`/api/view/${encodeURIComponent(id)}?part=related`)
      .then((r) => (r.ok ? (r.json() as Promise<RelatedData>) : Promise.reject(new Error(String(r.status)))))
      .then((d) => { relatedCache.set(id, d); return d; })
      .finally(() => inflight.delete(id));
    inflight.set(id, p);
  }
  return p;
}

export function useRelated(id: string): { data: RelatedData | null; loading: boolean; error: boolean; retry: () => void } {
  const [state, setState] = useState<{ id: string; data: RelatedData | null; error: boolean }>({ id: "", data: null, error: false });
  const [n, setN] = useState(0);
  useEffect(() => {
    let live = true;
    fetchRelated(id, n > 0).then((data) => live && setState({ id, data, error: false })).catch(() => live && setState({ id, data: null, error: true }));
    return () => { live = false; };
  }, [id, n]);
  const mine = state.id === id;
  return { data: mine ? state.data : null, loading: !mine, error: mine && state.error, retry: useCallback(() => setN((x) => x + 1), []) };
}

const kindWord = { video: "vídeo", podcast: "episódio", news: "matéria", community: "conversa" } as const;

function Row({ item, active, onPick }: { item: FeedEntry; active?: boolean; onPick: (i: FeedEntry) => void }) {
  return (
    <li className="group relative flex gap-3 rounded-xl p-1.5 transition-colors hover:bg-sf2">
      <button type="button" onClick={() => onPick(item)} aria-label={`Abrir ${kindWord[item.kind]}: ${item.title}`} className="flex min-w-0 flex-1 gap-3 text-left">
        <span className="relative aspect-video w-28 shrink-0 overflow-hidden rounded-lg bg-sf2 text-xs">
          <Art item={item} />
          {item.durationSec ? <span className="absolute bottom-1 right-1 rounded bg-black/75 px-1 font-mono text-[10px] text-white">{fmtTime(item.durationSec)}</span> : null}
          {item.progressPct > 1 && <span className="absolute inset-x-0 bottom-0 h-0.5 bg-white/30"><span className="block h-full bg-ac" style={{ width: `${Math.min(100, item.progressPct)}%` }} /></span>}
        </span>
        <span className="min-w-0 py-0.5">
          <span className={`line-clamp-2 text-sm font-semibold leading-snug ${active ? "text-ac2" : ""}`}>{item.title}</span>
          <span className="mt-0.5 block truncate text-xs text-mu">{item.sourceTitle}</span>
        </span>
      </button>
      <QueueButton id={item.id} className="grid size-8 shrink-0 place-items-center self-center rounded-lg text-mu opacity-70 hover:bg-bg hover:text-tx group-hover:opacity-100 aria-pressed:text-ac2" size={16} />
    </li>
  );
}

export type SideTab = "next" | "related" | "same";

/** "A seguir", "Relacionados" e "Da mesma fonte": coluna lateral do player e da leitura. */
export function SidePanel({ item, queue, onPick, sameLabel, className = "" }: { item: FeedEntry; queue: FeedEntry[]; onPick: (i: FeedEntry) => void; sameLabel: string; className?: string }) {
  const { data, loading, error, retry } = useRelated(item.id);
  const upcoming = queue.filter((x) => x.id !== item.id);
  const [tab, setTab] = useState<SideTab>("next");
  const tabs: [SideTab, string][] = [["next", "A seguir"], ["related", "Relacionados"], ["same", sameLabel]];
  const list = tab === "next" ? [...upcoming, ...(data?.related ?? []).filter((r) => !upcoming.some((u) => u.id === r.id))].slice(0, 14) : tab === "related" ? data?.related ?? [] : data?.same ?? [];
  const wait = loading && (tab !== "next" || upcoming.length === 0);
  return (
    <aside aria-label="Mais para ver" className={className}>
      <div role="tablist" aria-label="Mais para ver" className="flex gap-1 rounded-xl bg-sf2 p-1">
        {tabs.map(([k, label]) => (
          <button key={k} role="tab" id={`side-tab-${k}`} aria-selected={tab === k} aria-controls="side-panel" onClick={() => setTab(k)} className={`min-h-9 flex-1 rounded-lg px-2 text-[13px] font-semibold transition-colors ${tab === k ? "bg-bg text-tx shadow-sm" : "text-mu hover:text-tx"}`}>{label}</button>
        ))}
      </div>
      <div id="side-panel" role="tabpanel" aria-labelledby={`side-tab-${tab}`} className="mt-3">
        {tab === "next" && upcoming.length > 0 && <p className="mb-1 px-1.5 font-mono text-[11px] uppercase tracking-wider text-mu">Na sua fila Ver depois</p>}
        {wait ? (
          <ul aria-busy="true" aria-label="Carregando" className="space-y-2">
            {[0, 1, 2, 3, 4].map((i) => <li key={i} className="flex gap-3 p-1.5"><span className="aspect-video w-28 animate-pulse rounded-lg bg-sf2" /><span className="flex-1 space-y-2 py-1"><span className="block h-3 animate-pulse rounded bg-sf2" /><span className="block h-3 w-2/3 animate-pulse rounded bg-sf2" /></span></li>)}
          </ul>
        ) : list.length ? (
          <ul className="space-y-1">{list.map((x) => <Row key={x.id} item={x} onPick={onPick} />)}</ul>
        ) : (
          <div className="rounded-xl border border-dashed border-ln p-4 text-sm text-mu">
            {error ? (<>Não consegui carregar agora. <button type="button" onClick={retry} className="font-semibold text-ac2 underline">Tentar de novo</button></>) : "Nada por aqui ainda."}
          </div>
        )}
        {error && list.length > 0 && <button type="button" onClick={retry} className="mt-2 text-sm font-semibold text-ac2 underline">Recarregar sugestões</button>}
      </div>
    </aside>
  );
}
