"use client";

import type { ReactNode } from "react";
import { dequeueItem, markOpened } from "@/lib/actions";
import type { FeedEntry } from "@/lib/types";
import { usePlayer } from "./player";
import { alwaysOriginal } from "./reader";

/** Vídeo e podcast tocam no player; notícia e conversa abrem no modo leitura (ou direto no original, se a pessoa preferir). */
export function PlayButton({ item, className, children }: { item: FeedEntry; className?: string; children: ReactNode }) {
  const { open } = usePlayer();
  if (item.kind === "news" || item.kind === "community") {
    return (
      <a
        href={item.url}
        target="_blank"
        rel="noopener noreferrer"
        onClick={(e) => {
          // Clique com Ctrl/Cmd/Shift ou botão do meio continua abrindo outra aba, como link.
          if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0 || alwaysOriginal()) {
            void markOpened(item.id).then(() => dequeueItem(item.id));
            return;
          }
          e.preventDefault();
          open(item);
        }}
        className={className}
      >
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
