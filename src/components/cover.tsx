import { coverColors } from "@/lib/cover";
import type { FeedEntry } from "@/lib/types";

const KIND_ICON = {
  video: "M9 7l9 5-9 5z",
  podcast: "M12 4a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V7a3 3 0 0 0-3-3zM6 11a6 6 0 0 0 12 0M12 17v3",
  news: "M5 6h14M5 11h14M5 16h9",
  community: "M5 5h14v10H9l-4 4z",
} as const;

/** Imagem da fonte, ou uma capa gerada quando a fonte não manda imagem. */
export function Cover({ item, className = "", priority = false }: { item: FeedEntry; className?: string; priority?: boolean }) {
  if (item.imageUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={item.imageUrl} alt="" loading={priority ? "eager" : "lazy"} decoding="async" referrerPolicy="no-referrer" className={`size-full object-cover ${className}`} />
    );
  }
  const { bg, fg } = coverColors(item.sourceTitle || item.title);
  const initial = (item.sourceTitle || item.title).trim().charAt(0).toUpperCase();
  return (
    <span className={`relative grid size-full place-items-center overflow-hidden ${className}`} style={{ background: bg, color: fg }}>
      <span aria-hidden className="display select-none text-[7rem] font-semibold leading-none opacity-90">{initial}</span>
      <svg className="absolute bottom-3 left-3" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d={KIND_ICON[item.kind]} />
      </svg>
    </span>
  );
}
