import { coverGradient } from "@/lib/cover";
import type { FeedEntry } from "@/lib/types";

const KIND_ICON = {
  video: "M9 7l9 5-9 5z",
  podcast: "M12 4a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V7a3 3 0 0 0-3-3zM6 11a6 6 0 0 0 12 0M12 17v3",
  news: "M5 6h14M5 11h14M5 16h9",
} as const;

/** Imagem da fonte, ou uma capa gerada quando a fonte não manda imagem. */
export function Cover({ item, className = "", priority = false }: { item: FeedEntry; className?: string; priority?: boolean }) {
  if (item.imageUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={item.imageUrl} alt="" loading={priority ? "eager" : "lazy"} decoding="async" referrerPolicy="no-referrer" className={`size-full object-cover ${className}`} />
    );
  }
  return (
    <span className={`relative grid size-full place-items-center ${className}`} style={{ background: coverGradient(item) }}>
      <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="white" strokeOpacity=".85" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d={KIND_ICON[item.kind]} />
      </svg>
    </span>
  );
}
