"use client";

import { useEffect, useRef, useState } from "react";
import { ActionBar, btn, D, Description, Ico, pill, SidePanel } from "@/components/player-ui";
import { useQueue } from "@/components/queue";
import { dequeueItem, markOpened, setLike, setSaved } from "@/lib/actions";
import { cleanDescription, paragraphs, readMinutes } from "@/lib/view-format";
import type { FeedEntry } from "@/lib/types";
import type { ViewText } from "@/app/api/view/[id]/route";

export const OPEN_ORIGINAL_KEY = "pulse:openorig";
export const alwaysOriginal = (): boolean => {
  try { return localStorage.getItem(OPEN_ORIGINAL_KEY) === "1"; } catch { return false; }
};

const SIZES = [17, 19, 21];

/** Modo leitura (notícia) e painel de conversa (comunidade): texto lido na hora, só para quem está logado, sem guardar no banco. */
export function Reader({ item, onClose, onOpen }: { item: FeedEntry; onClose: () => void; onOpen: (i: FeedEntry) => void }) {
  const queue = useQueue();
  const [liked, setLiked] = useState(item.liked);
  const [saved, setSavedState] = useState(item.saved);
  const [state, setState] = useState<{ id: string; status: "ok" | "fail"; data: ViewText | null } | null>(null);
  const [size, setSize] = useState(() => {
    try { const s = Number(localStorage.getItem("pulse:readsize")); return s >= 0 && s < SIZES.length ? s : 1; } catch { return 1; }
  });
  const [orig, setOrig] = useState(alwaysOriginal);
  const [imgBad, setImgBad] = useState(false);
  const closeBtn = useRef<HTMLButtonElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const isCommunity = item.kind === "community";
  const metric = (item as FeedEntry & { metric?: string | null }).metric ?? null;

  useEffect(() => {
    void markOpened(item.id).then(() => dequeueItem(item.id));
    root.current?.scrollTo({ top: 0 });
    closeBtn.current?.focus();
  }, [item.id]);
  useEffect(() => {
    const ctrl = new AbortController();
    fetch(`/api/view/${encodeURIComponent(item.id)}?part=text`, { signal: ctrl.signal })
      .then((r) => (r.ok ? (r.json() as Promise<ViewText>) : Promise.reject(new Error(String(r.status)))))
      .then((data) => setState({ id: item.id, status: "ok", data }))
      .catch((e) => { if (e?.name !== "AbortError") setState({ id: item.id, status: "fail", data: null }); });
    return () => ctrl.abort();
  }, [item.id]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); onClose(); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const loading = !state || state.id !== item.id;
  const data = state?.id === item.id ? state.data : null;
  const body = data ? cleanDescription(data.texto) : "";
  const summary = item.summary ?? "";
  // O texto lido só vale se trouxe mais que o resumo salvo; senão é bloqueio ou paywall.
  const full = !loading && !!data && body.length > summary.length + 80 && !(data.aviso && /paywall|bloque|não devolveu|não abriu/i.test(data.aviso) && body.length < 400);
  const text = full ? body : "";
  const blocks = paragraphs(text);
  const minutes = text ? readMinutes(text) : null;
  const site = data?.site ?? item.sourceTitle;
  const px = SIZES[size];
  const changeSize = (d: number) => { const n = Math.min(SIZES.length - 1, Math.max(0, size + d)); setSize(n); try { localStorage.setItem("pulse:readsize", String(n)); } catch { /* só agora */ } };
  const toggleOrig = () => { const v = !orig; setOrig(v); try { localStorage.setItem(OPEN_ORIGINAL_KEY, v ? "1" : "0"); } catch { /* só agora */ } };
  const react = (v: -1 | 1) => { const n = liked === v ? 0 : v; setLiked(n); void setLike(item.id, n); };
  const save = () => { setSavedState(!saved); void setSaved(item.id, !saved); };

  const originalLink = (cls: string) => (
    <a href={item.url} target="_blank" rel="noopener noreferrer" className={cls}>{isCommunity ? "Abrir a conversa" : "Abrir no original"} <Ico d={D.ext} size={16} /></a>
  );

  return (
    <div ref={root} role="dialog" aria-modal="false" aria-label={isCommunity ? "Conversa" : "Leitura"} data-reader className="paper theater-in fixed inset-0 z-[45] overflow-y-auto bg-bg">
      <div className="sticky top-0 z-10 border-b border-ln bg-bg/95 backdrop-blur">
        <div className="mx-auto flex min-h-14 max-w-[1280px] items-center gap-2 px-4 md:px-8">
          <button ref={closeBtn} type="button" onClick={onClose} aria-label="Fechar leitura" className={btn}><Ico d={D.x} size={18} /></button>
          <span className="flex-1 truncate font-mono text-[11px] uppercase tracking-wider text-mu">{isCommunity ? "Conversa" : "Leitura"} · {site}</span>
          {!isCommunity && (
            <div className="hidden items-center gap-1 sm:flex" role="group" aria-label="Tamanho da letra">
              <button type="button" onClick={() => changeSize(-1)} disabled={size === 0} aria-label="Diminuir a letra" className={`${btn} !size-9 text-xs font-bold disabled:opacity-40`}>A-</button>
              <button type="button" onClick={() => changeSize(1)} disabled={size === SIZES.length - 1} aria-label="Aumentar a letra" className={`${btn} !size-9 text-base font-bold disabled:opacity-40`}>A+</button>
            </div>
          )}
          {originalLink(`${pill} !min-h-9`)}
        </div>
      </div>

      <div className="mx-auto grid max-w-[1280px] gap-x-12 px-4 pb-24 pt-8 md:px-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <article className="min-w-0">
          <div className="mx-auto max-w-[44rem]">
            <p className="font-mono text-[11px] uppercase tracking-wider text-k-news">{isCommunity ? "Conversa" : "Notícia"} · {site}</p>
            <h1 className="mt-3 text-3xl font-semibold leading-[1.15] tracking-tight md:text-[2.6rem]">{item.title}</h1>
            <p className="mt-4 text-sm text-mu">
              {data?.autor ? `${data.autor} · ` : ""}
              {new Date(data?.data && !Number.isNaN(Date.parse(data.data)) ? data.data : item.publishedAt).toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric" })}
              {minutes ? ` · ${minutes} min de leitura` : ""}
              {metric ? ` · ${metric}` : ""}
            </p>
            {item.imageUrl && !imgBad && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={item.imageUrl} alt="" referrerPolicy="no-referrer" onError={() => setImgBad(true)} className="mt-6 aspect-[16/9] w-full rounded-2xl bg-sf2 object-cover" />
            )}
            <div className="mt-6"><ActionBar item={item} liked={liked} saved={saved} onLike={react} onSave={save} /></div>

            <div className="mt-8" aria-live="polite" aria-busy={loading}>
              {loading ? (
                <div className="space-y-3" aria-label="Carregando o texto">
                  {[100, 96, 100, 88, 100, 92, 70].map((w, i) => <div key={i} className="h-4 animate-pulse rounded bg-sf2" style={{ width: `${w}%` }} />)}
                </div>
              ) : full ? (
                isCommunity ? (
                  <Description text={text} lines={12} />
                ) : (
                  <div className="space-y-5 leading-[1.75] text-tx/90 [overflow-wrap:anywhere]" style={{ fontSize: px }}>
                    {blocks.map((lines, i) => <p key={i}>{lines.join(" ")}</p>)}
                    {data?.truncado && <p className="text-sm text-mu">O texto foi cortado aqui. Continue no original.</p>}
                  </div>
                )
              ) : (
                <div>
                  {summary && <p className="leading-[1.75] text-tx/90" style={{ fontSize: px }}>{summary}</p>}
                  <div className="mt-5 rounded-2xl border border-ln bg-sf2 p-5">
                    <p className="text-sm font-semibold">{isCommunity ? "Esta conversa fica no site de origem." : `Não deu para trazer o texto completo de ${site}.`}</p>
                    <p className="mt-1 text-sm text-mu">{isCommunity ? "Aqui está o resumo e a métrica. Os comentários ficam no original." : "Pode ser paywall, bloqueio do site ou página sem texto. O resumo salvo está acima."}</p>
                    {originalLink("mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl bg-tx px-5 text-sm font-semibold text-bg hover:opacity-90")}
                  </div>
                </div>
              )}
            </div>

            <div className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-ln pt-5 text-sm text-mu">
              <span>Fonte: <b className="text-tx">{site}</b>. O texto é lido na hora, só para você, e não fica guardado no Pulse.</span>
              <label className="flex min-h-9 items-center gap-2">
                <input type="checkbox" checked={orig} onChange={toggleOrig} className="size-4 accent-[var(--ac)]" />
                Sempre abrir o original
              </label>
            </div>
          </div>
        </article>

        <SidePanel
          item={item}
          queue={queue.items.filter((x) => x.kind === item.kind)}
          sameLabel="Mais da fonte"
          onPick={(x) => onOpen(x)}
          className="mt-10 min-w-0 lg:sticky lg:top-20 lg:mt-0 lg:self-start"
        />
      </div>
    </div>
  );
}


