/** Mini-player arrastável: pontos de encaixe, tamanhos e área segura. Lógica pura (testada). */

export type Anchor = "tl" | "tr" | "bl" | "br" | "bc";
export type MiniSize = "s" | "m" | "l";
export interface Dock { anchor: Anchor; size: MiniSize }
export interface Box { x: number; y: number; w: number; h: number }
export interface Insets { top: number; right: number; bottom: number; left: number }

export const ANCHORS: Anchor[] = ["tl", "tr", "bl", "bc", "br"];
export const SIZES: MiniSize[] = ["s", "m", "l"];
/** Largura do mini em px por tamanho (vídeo e áudio). */
export const WIDTH: Record<MiniSize, number> = { s: 288, m: 384, l: 560 };
export const DEFAULT_DOCK: Dock = { anchor: "br", size: "m" };
export const DOCK_KEY = "pulse:mini";

/** Margens livres: no celular a barra de baixo (~88 px) e a de cima; no desktop o trilho lateral. */
export function safeInsets(vw: number): Insets {
  return vw < 768 ? { top: 12, right: 12, bottom: 96, left: 12 } : { top: 16, right: 16, bottom: 16, left: 104 };
}

export function anchorBox(a: Anchor, vw: number, vh: number, w: number, h: number): Box {
  const s = safeInsets(vw);
  const cw = Math.min(w, vw - s.left - s.right);
  const left = s.left;
  const right = vw - s.right - cw;
  const top = s.top;
  const bottom = vh - s.bottom - h;
  const center = Math.round((s.left + vw - s.right - cw) / 2);
  const pos: Record<Anchor, [number, number]> = { tl: [left, top], tr: [right, top], bl: [left, bottom], br: [right, bottom], bc: [center, bottom] };
  const [x, y] = pos[a];
  return { x, y: Math.max(top, y), w: cw, h };
}

export const clampBox = (b: Box, vw: number, vh: number): Box => {
  const s = safeInsets(vw);
  return { ...b, x: Math.min(Math.max(b.x, 0), Math.max(0, vw - b.w)), y: Math.min(Math.max(b.y, s.top > 12 ? 0 : 0), Math.max(0, vh - b.h)) };
};

/** Ponto de encaixe mais perto do centro do mini ao soltar. */
export function nearestAnchor(b: Box, vw: number, vh: number): Anchor {
  const cx = b.x + b.w / 2;
  const cy = b.y + b.h / 2;
  let best: Anchor = "br";
  let bestD = Infinity;
  for (const a of ANCHORS) {
    const t = anchorBox(a, vw, vh, b.w, b.h);
    const d = (t.x + t.w / 2 - cx) ** 2 + (t.y + t.h / 2 - cy) ** 2;
    if (d < bestD) { bestD = d; best = a; }
  }
  return best;
}

/** Setas movem entre encaixes: esquerda/direita na mesma linha, cima/baixo entre a linha de cima e a de baixo. */
export function stepAnchor(a: Anchor, dir: "left" | "right" | "up" | "down"): Anchor {
  const top = a === "tl" || a === "tr";
  if (dir === "up") return top ? a : a === "bl" ? "tl" : "tr";
  if (dir === "down") return top ? (a === "tl" ? "bl" : "br") : a;
  if (top) return dir === "left" ? "tl" : "tr";
  const row: Anchor[] = ["bl", "bc", "br"];
  const i = row.indexOf(a);
  return row[Math.min(2, Math.max(0, i + (dir === "left" ? -1 : 1)))];
}

export const nextSize = (s: MiniSize): MiniSize => SIZES[(SIZES.indexOf(s) + 1) % SIZES.length];

export function parseDock(raw: string | null): Dock {
  try {
    const v = JSON.parse(raw ?? "") as Partial<Dock>;
    return { anchor: ANCHORS.includes(v.anchor as Anchor) ? (v.anchor as Anchor) : DEFAULT_DOCK.anchor, size: SIZES.includes(v.size as MiniSize) ? (v.size as MiniSize) : DEFAULT_DOCK.size };
  } catch { return DEFAULT_DOCK; }
}
