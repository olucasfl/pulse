/** Formatação pura do visualizador: tempo, tempo de leitura e texto de descrição com links, hashtags e minutagens. */

export const fmtTime = (sec: number): string => {
  const s = Math.max(0, Math.floor(sec || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${r}` : `${m}:${r}`;
};

/** "1:02:03" ou "12:34" em segundos; null se não for minutagem. */
export function parseTimestamp(s: string): number | null {
  const m = /^(?:(\d{1,2}):)?(\d{1,2}):(\d{2})$/.exec(s.trim());
  if (!m) return null;
  const [h, mi, se] = [Number(m[1] ?? 0), Number(m[2]), Number(m[3])];
  if (mi > 59 && m[1] != null) return null;
  if (se > 59) return null;
  return h * 3600 + mi * 60 + se;
}

export const readMinutes = (text: string, wpm = 200): number => Math.max(1, Math.round(text.split(/\s+/).filter(Boolean).length / wpm));

export type Seg =
  | { t: "text"; v: string }
  | { t: "link"; v: string; href: string }
  | { t: "tag"; v: string }
  | { t: "time"; v: string; sec: number };

const TOKEN = /(https?:\/\/[^\s<>"]+)|((?<![\p{L}\p{N}_#])#[\p{L}\p{N}_]{2,})|((?<![\d:])(?:\d{1,2}:)?\d{1,2}:\d{2}(?![\d:]))/gu;

/** Uma linha em pedaços: texto, link clicável, hashtag e minutagem. */
export function segments(line: string, withTime = true): Seg[] {
  const out: Seg[] = [];
  let last = 0;
  for (const m of line.matchAll(TOKEN)) {
    const at = m.index ?? 0;
    let token = m[0];
    if (m[1]) {
      const trimmed = token.replace(/[.,;:!?)\]]+$/, "");
      token = trimmed;
    }
    if (m[3]) {
      const sec = withTime ? parseTimestamp(token) : null;
      if (sec == null) continue;
      if (at > last) out.push({ t: "text", v: line.slice(last, at) });
      out.push({ t: "time", v: token, sec });
    } else {
      if (at > last) out.push({ t: "text", v: line.slice(last, at) });
      out.push(m[1] ? { t: "link", v: token, href: token } : { t: "tag", v: token });
    }
    last = at + token.length;
  }
  if (last < line.length) out.push({ t: "text", v: line.slice(last) });
  return out;
}

/** Parágrafos separados por linha em branco; dentro de cada um, uma lista de linhas. */
export function paragraphs(text: string): string[][] {
  return text
    .replace(/\r/g, "")
    .split(/\n{2,}/)
    .map((p) => p.split("\n").map((l) => l.trim()).filter(Boolean))
    .filter((p) => p.length);
}

/** Texto bruto da descrição: tira etiquetas HTML que sobraram e junta quebras demais. */
export function cleanDescription(raw: string): string {
  return raw
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Linhas que começam com minutagem formam capítulos (precisa de pelo menos 2, em ordem). */
export function chapters(text: string): { sec: number; label: string }[] {
  const out: { sec: number; label: string }[] = [];
  for (const line of text.split("\n")) {
    const m = /^\s*[-–•*]?\s*((?:\d{1,2}:)?\d{1,2}:\d{2})\s*[-–:.)]?\s*(.+)$/.exec(line);
    const sec = m ? parseTimestamp(m[1]) : null;
    if (m && sec != null) out.push({ sec, label: m[2].trim() });
  }
  return out.length >= 2 && out.every((c, i) => i === 0 || c.sec >= out[i - 1].sec) ? out : [];
}

/** Só endereços http(s) viram link. */
export const safeHref = (h: string): string | null => {
  try { const u = new URL(h); return u.protocol === "http:" || u.protocol === "https:" ? u.href : null; } catch { return null; }
};
