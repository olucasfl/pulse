import { setLike, setSaved } from "@/lib/actions";
import type { FeedEntry } from "@/lib/types";
import { PlayButton } from "./play-button";

const KIND_LABEL = { news: "Notícia", video: "Vídeo", podcast: "Podcast" } as const;

function ago(iso: string): string {
  const h = Math.round((Date.now() - new Date(iso).getTime()) / 3_600_000);
  if (h < 1) return "agora há pouco";
  if (h < 24) return `há ${h} h`;
  return `há ${Math.round(h / 24)} d`;
}

function dur(sec: number | null): string | null {
  if (!sec) return null;
  const m = Math.round(sec / 60);
  return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`;
}

const btn = "grid size-11 place-items-center rounded-xl border border-ln text-mu transition-colors hover:bg-sf2";
const on = "border-ac2 bg-sf2 text-ac2";

export function ItemCard({ item }: { item: FeedEntry }) {
  const d = dur(item.durationSec);
  return (
    <article className="flex flex-col">
      <PlayButton item={item} className="group relative block aspect-video w-full overflow-hidden rounded-xl bg-bg2 text-left">
        {item.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={item.imageUrl} alt="" loading="lazy" className="size-full object-cover transition-transform duration-300 group-hover:scale-105" />
        ) : (
          <span className="grid size-full place-items-center bg-gradient-to-br from-ac/40 to-ac2/20 font-mono text-xs uppercase text-mu">{KIND_LABEL[item.kind]}</span>
        )}
        <span className="absolute left-2 top-2 rounded-md bg-black/60 px-2 py-1 font-mono text-[11px] text-white">{KIND_LABEL[item.kind]}</span>
        {d && <span className="absolute bottom-2 right-2 rounded-md bg-black/60 px-2 py-1 font-mono text-[11px] text-white">{d}</span>}
        {item.progressPct > 0 && (
          <span className="absolute inset-x-0 bottom-0 h-1 bg-white/25">
            <span className="block h-full bg-ac2" style={{ width: `${item.progressPct}%` }} />
          </span>
        )}
        <span className="sr-only">Abrir {item.title}</span>
      </PlayButton>
      <h3 className="mt-2.5 line-clamp-2 font-semibold leading-snug">{item.title}</h3>
      <p className="mt-0.5 text-xs text-mu">
        {item.sourceTitle} · {ago(item.publishedAt)}
      </p>
      {item.summary && <p className="mt-2 line-clamp-2 text-sm text-mu">{item.summary}</p>}
      <div className="mt-3 flex gap-2">
        <form action={setLike.bind(null, item.id, item.liked === 1 ? 0 : 1)}>
          <button aria-label="Gostei" aria-pressed={item.liked === 1} className={`${btn} ${item.liked === 1 ? on : ""}`}>👍</button>
        </form>
        <form action={setLike.bind(null, item.id, item.liked === -1 ? 0 : -1)}>
          <button aria-label="Não quero ver algo assim" aria-pressed={item.liked === -1} className={`${btn} ${item.liked === -1 ? on : ""}`}>👎</button>
        </form>
        <form action={setSaved.bind(null, item.id, !item.saved)}>
          <button aria-label={item.saved ? "Remover dos salvos" : "Salvar"} aria-pressed={item.saved} className={`${btn} ${item.saved ? on : ""}`}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill={item.saved ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"><path d="M6 4h12v17l-6-4-6 4z" /></svg>
          </button>
        </form>
        <a href={item.url} target="_blank" rel="noopener noreferrer" aria-label="Abrir no original" className={`${btn} ml-auto`}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" /></svg>
        </a>
      </div>
    </article>
  );
}
