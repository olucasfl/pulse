"use client";

import type { ReactNode } from "react";
import { dequeueItem, markOpened } from "@/lib/actions";
import type { FeedEntry } from "@/lib/types";
import { usePlayer } from "./player";

/** Vídeo e podcast tocam no player; notícia abre o site original em outra aba. */
export function PlayButton({ item, className, children }: { item: FeedEntry; className?: string; children: ReactNode }) {
  const { open } = usePlayer();
  if (item.kind === "news" || item.kind === "community") {
    return (
      <a href={item.url} target="_blank" rel="noopener noreferrer" onClick={() => void markOpened(item.id).then(() => dequeueItem(item.id))} className={className}>
        {children}
      </a>
    );
  }
  return (
    <button type="button" onClick={() => open(item)} className={className}>
      {children}
    </button>
  );
}
