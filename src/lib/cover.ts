import type { FeedEntry } from "./types";

/** Matiz estável (0-359) a partir de um texto: itens sem imagem ganham uma capa própria, sempre igual. */
export function hueFor(text: string): number {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) >>> 0;
  return h % 360;
}

export function coverGradient(e: Pick<FeedEntry, "title" | "sourceTitle">): string {
  const a = hueFor(e.sourceTitle || e.title);
  const b = (a + 55) % 360;
  return `radial-gradient(90% 100% at 10% 0%, hsl(${a} 80% 52% / .95), transparent 60%), radial-gradient(80% 90% at 100% 100%, hsl(${b} 85% 48% / .9), transparent 58%), linear-gradient(160deg, hsl(${a} 40% 14%), hsl(${b} 50% 7%))`;
}
