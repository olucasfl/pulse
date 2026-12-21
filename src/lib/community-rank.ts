/** Medida e ranking da aba Comunidade. Cada fonte mede de um jeito, então só se compara dentro da própria fonte. */

const nf = new Intl.NumberFormat("pt-BR");

/** "200+", "1 mil+", "2 mi+": o Google só informa uma faixa mínima, não o número exato. */
function approx(n: number): string {
  if (n >= 1_000_000) return `${nf.format(Math.round((n / 1_000_000) * 10) / 10)} mi+`;
  if (n >= 1_000) return `${nf.format(Math.round((n / 1_000) * 10) / 10)} mil+`;
  return `${nf.format(n)}+`;
}

/** Texto da medida, conforme o que a fonte conta. null quando não há número. */
export function metricLabel(sourceTitle: string, score: number | null | undefined): string | null {
  if (score == null || !Number.isFinite(score) || score <= 0) return null;
  const t = sourceTitle.toLowerCase();
  if (t.includes("google")) return `${approx(score)} buscas`;
  if (t.includes("wikip")) return `${nf.format(score)} leituras`;
  if (t.includes("bluesky") || t.includes("mastodon")) return `${nf.format(score)} ${score === 1 ? "post" : "posts"}`;
  if (t.includes("hacker news") || t.includes("hnrss")) return `${nf.format(score)} ${score === 1 ? "comentário" : "comentários"}`;
  return `${nf.format(score)} ${score === 1 ? "ponto" : "pontos"}`;
}

export interface Scored {
  id: string;
  sourceId: string;
  score: number | null;
  publishedAt: string;
  lang: "pt" | "en" | null;
}

/**
 * "Calor" de 0 a 1 de cada item, calculado só entre os itens da mesma fonte:
 * metade vem do tamanho relativo ao maior da fonte (em escala de log) e metade da posição no ranking da fonte.
 * Itens sem medida ficam frios (0), para não competir com os que têm número.
 */
export function heatMap(items: Scored[]): Map<string, number> {
  const bySource = new Map<string, Scored[]>();
  for (const i of items) if (i.score != null && i.score > 0) bySource.set(i.sourceId, [...(bySource.get(i.sourceId) ?? []), i]);
  const heat = new Map<string, number>();
  for (const list of bySource.values()) {
    const sorted = [...list].sort((a, b) => (b.score! - a.score!) || b.publishedAt.localeCompare(a.publishedAt));
    const max = Math.log1p(sorted[0].score!);
    sorted.forEach((i, idx) => {
      const rel = max > 0 ? Math.log1p(i.score!) / max : 1;
      const pos = sorted.length > 1 ? 1 - idx / (sorted.length - 1) : 1;
      heat.set(i.id, Math.round((0.5 * rel + 0.5 * pos) * 1000) / 1000);
    });
  }
  for (const i of items) if (!heat.has(i.id)) heat.set(i.id, 0);
  return heat;
}

/**
 * Top N mais comentados: ordena pelo calor, com bônus para português e no máximo `perSource` por fonte,
 * para uma fonte só não ocupar a lista inteira. Só entram itens com medida.
 */
export function topCommented<T extends Scored>(items: T[], heat: Map<string, number>, opts: { limit?: number; perSource?: number; ptBonus?: number } = {}): T[] {
  const { limit = 10, perSource = 4, ptBonus = 0.3 } = opts;
  const value = (i: T) => (heat.get(i.id) ?? 0) + (i.lang === "pt" ? ptBonus : 0);
  const sorted = items.filter((i) => i.score != null && i.score > 0).sort((a, b) => value(b) - value(a) || b.publishedAt.localeCompare(a.publishedAt));
  const used = new Map<string, number>();
  const out: T[] = [];
  for (const i of sorted) {
    if (out.length >= limit) break;
    if ((used.get(i.sourceId) ?? 0) >= perSource) continue;
    used.set(i.sourceId, (used.get(i.sourceId) ?? 0) + 1);
    out.push(i);
  }
  return out;
}

/** Endereço que abria o XML do feed do Google Trends (itens antigos): vira uma busca pelo título. */
export function fixTrendsUrl(url: string, title: string): string {
  return /trends\.google\.com\/trending\/rss/.test(url) ? `https://www.google.com/search?q=${encodeURIComponent(title)}` : url;
}

/** 1234 -> "1,2 mil", 12000 -> "12 mil", 2500000 -> "2,5 mi". */
export function abbr(n: number): string {
  const f = (v: number) => nf.format(Math.round(v * 10) / 10);
  if (n >= 1_000_000) return `${f(n / 1_000_000)} mi`;
  if (n >= 1_000) return `${n >= 10_000 ? nf.format(Math.round(n / 1_000)) : f(n / 1_000)} mil`;
  return nf.format(n);
}

/** Rótulo do YouTube em alta: comentários e visualizações; sem comentários (desativados), só visualizações. */
export function youtubeLabel(comments: number | null, views: number | null): string | null {
  const parts: string[] = [];
  if (comments != null) parts.push(`${abbr(comments)} ${comments === 1 ? "comentário" : "comentários"}`);
  if (views != null) parts.push(`${abbr(views)} ${views === 1 ? "visualização" : "visualizações"}`);
  return parts.length ? parts.join(" · ") : null;
}
