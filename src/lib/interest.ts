import { normalize } from "./topics";

/** Um item com o qual a pessoa interagiu, já com os dados do item e da fonte. */
export interface Signal {
  itemId: string;
  sourceId: string;
  sourceTitle: string;
  category: string | null;
  kind: "news" | "video" | "podcast" | "community";
  title: string;
  summary: string | null;
  /** Quando a interação aconteceu (ISO). */
  at: string;
  opened: boolean;
  progressPct: number;
  liked: -1 | 0 | 1;
  saved: boolean;
}

export interface Profile {
  /** Termo (palavra ou par de palavras, sem acento) → peso. Negativo = a pessoa não quer ver. */
  terms: Map<string, number>;
  /** Termo → título da fonte que mais contribuiu (para explicar a recomendação). */
  termFrom: Map<string, string>;
  /** Categoria da fonte → peso. */
  categories: Map<string, number>;
  /** Categoria → título da fonte que mais contribuiu. */
  categoryFrom: Map<string, string>;
  /** Fonte → peso (negativo: rejeitada). */
  sources: Map<string, { title: string; weight: number }>;
  /** Quantos sinais entraram. Sem histórico o perfil é vazio e nada muda no ranking. */
  signals: number;
}

export const EMPTY_PROFILE: Profile = { terms: new Map(), termFrom: new Map(), categories: new Map(), categoryFrom: new Map(), sources: new Map(), signals: 0 };

const STOP = new Set(
  (
    "de da do das dos em no na nos nas um uma uns umas por para com sem sobre entre ate apos desde ante contra que como mais menos muito muita muitos muitas " +
    "isso isto esse essa esses essas este esta estes estas aquele aquela seu sua seus suas meu minha nosso nossa ele ela eles elas voce voces nao sim ser estar " +
    "foi sao era tem ter ver vai vem pode podem fazer faz feito quando onde quem qual quais porque pois mas ou e a o as os ao aos se ja ainda tambem so " +
    "the and for with from that this are was were you your have has not but all can will just about into over what when who how why more new video episodio " +
    "podcast parte ep ao vivo canal inscreva link youtube http https www com br"
  ).split(" "),
);

/** Palavras e pares de palavras relevantes de um texto (sem acento, sem número, sem palavra comum). */
export function tokenize(text: string): { words: string[]; bigrams: string[] } {
  const raw = normalize(text).split(/[^a-z0-9]+/).filter(Boolean);
  const words: string[] = [];
  const bigrams: string[] = [];
  let prev: string | null = null;
  for (const w of raw) {
    const ok = w.length >= 4 && !/\d/.test(w) && !STOP.has(w);
    if (!ok) { prev = null; continue; }
    words.push(w);
    if (prev) bigrams.push(`${prev} ${w}`);
    prev = w;
  }
  return { words: [...new Set(words)], bigrams: [...new Set(bigrams)] };
}

const HALF_LIFE_DAYS = 30;
const DAY = 86_400_000;

/** Quanto essa interação diz sobre o gosto: positivo (gostou/assistiu) ou negativo (não quer ver). */
export function engagement(s: Pick<Signal, "opened" | "progressPct" | "liked" | "saved" | "kind">): number {
  if (s.liked === -1) return -1.5;
  let e = 0;
  if (s.opened) e += s.kind === "community" ? 0.25 : 0.5;
  if (s.progressPct >= 20) e += 0.5 + s.progressPct / 200;
  if (s.liked === 1) e += 1;
  if (s.saved) e += 0.8;
  return e;
}

/** Monta o perfil implícito a partir das interações recentes (já filtradas pela janela de dias). */
export function buildProfile(signals: Signal[], now = new Date()): Profile {
  const terms = new Map<string, number>();
  const termSources = new Map<string, Map<string, number>>();
  const categories = new Map<string, number>();
  const catSources = new Map<string, Map<string, number>>();
  const sources = new Map<string, { title: string; weight: number }>();
  let used = 0;

  const bump = (m: Map<string, Map<string, number>>, key: string, from: string, w: number) => {
    const inner = m.get(key) ?? new Map<string, number>();
    inner.set(from, (inner.get(from) ?? 0) + w);
    m.set(key, inner);
  };
  const top = (m: Map<string, number> | undefined): string | undefined => (m ? [...m.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] : undefined);

  for (const s of signals) {
    const e = engagement(s);
    if (e === 0) continue;
    const ageDays = Math.max(0, (now.getTime() - new Date(s.at).getTime()) / DAY);
    const w = e * Math.pow(0.5, ageDays / HALF_LIFE_DAYS);
    used++;
    const t = tokenize(s.title);
    const d = tokenize((s.summary ?? "").slice(0, 300));
    const add = (term: string, k: number) => {
      terms.set(term, (terms.get(term) ?? 0) + w * k);
      if (w > 0) bump(termSources, term, s.sourceTitle, w * k);
    };
    for (const x of t.words) add(x, 1);
    for (const x of t.bigrams) add(x, 1.4);
    for (const x of d.words) if (!t.words.includes(x)) add(x, 0.4);
    for (const x of d.bigrams) if (!t.bigrams.includes(x)) add(x, 0.5);
    const cur = sources.get(s.sourceId) ?? { title: s.sourceTitle, weight: 0 };
    cur.weight += w;
    sources.set(s.sourceId, cur);
    if (s.category) {
      categories.set(s.category, (categories.get(s.category) ?? 0) + w);
      if (w > 0) bump(catSources, s.category, s.sourceTitle, w);
    }
  }

  // Guarda só os termos mais fortes (nos dois sentidos) para o perfil ficar pequeno.
  const kept = [...terms.entries()].filter(([, v]) => Math.abs(v) >= 0.05).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 120);
  const termsOut = new Map(kept);
  const termFrom = new Map<string, string>();
  for (const [term] of kept) {
    const from = top(termSources.get(term));
    if (from) termFrom.set(term, from);
  }
  const categoryFrom = new Map<string, string>();
  for (const [c] of categories) {
    const from = top(catSources.get(c));
    if (from) categoryFrom.set(c, from);
  }
  return { terms: termsOut, termFrom, categories, categoryFrom, sources, signals: used };
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/** Soma dos pesos dos termos do texto que o perfil conhece, e qual termo mais pesou. */
function match(text: string, p: Profile): { raw: number; best: string | null } {
  if (p.terms.size === 0) return { raw: 0, best: null };
  const t = tokenize(text);
  let raw = 0;
  let best: string | null = null;
  let bestV = 0;
  for (const x of [...t.words, ...t.bigrams]) {
    const v = p.terms.get(x);
    if (v === undefined) continue;
    raw += clamp(v, -3, 3);
    if (v > bestV) { bestV = v; best = x; }
  }
  return { raw, best };
}

const MAX_BOOST = 0.5;
const MAX_DROP = -0.3;

/** Efeito no ranking: até +0.5 para o que se parece com o que a pessoa assiste, até -0.3 para o que se parece com o que ela rejeitou. Nunca esconde. */
export function interestEffect(c: { text?: string; category?: string | null; sourceId?: string }, p?: Profile): number {
  if (!p || p.signals === 0) return 0;
  const { raw } = c.text ? match(c.text, p) : { raw: 0 };
  const sim = raw >= 0 ? 1 - Math.exp(-raw / 6) : -(1 - Math.exp(raw / 6));
  let cat = 0;
  if (c.category) {
    const maxCat = Math.max(0.0001, ...[...p.categories.values()].map(Math.abs));
    cat = clamp((p.categories.get(c.category) ?? 0) / maxCat, -1, 1) * 0.12;
  }
  const own = c.sourceId ? p.sources.get(c.sourceId)?.weight ?? 0 : 0;
  // A própria fonte já conta na afinidade por curtidas; aqui só o que o perfil acrescenta.
  const total = (sim >= 0 ? sim * MAX_BOOST : sim * -MAX_DROP) + cat + (own < 0 ? clamp(own / 3, -1, 0) * 0.1 : 0);
  return clamp(total, MAX_DROP, MAX_BOOST);
}

/** Motivo para mostrar na tela: "Porque você assiste X". Só quando o item vem de outra fonte e o efeito é relevante. */
export function interestReason(c: { text?: string; sourceTitle?: string }, p?: Profile): string | null {
  if (!p || p.signals === 0 || !c.text) return null;
  const { raw, best } = match(c.text, p);
  if (!best || raw < 1.2) return null;
  const from = p.termFrom.get(best);
  if (!from || from === c.sourceTitle) return null;
  return `Porque você assiste ${from}`;
}

export interface CatalogSource {
  id: string;
  title: string;
  kind: "news" | "video" | "podcast" | "community";
  category: string | null;
  lang: "pt" | "en" | null;
  subscribed: boolean;
}

export interface Suggestion {
  source: CatalogSource;
  score: number;
  reason: string;
}

/** Fontes do catálogo, ainda não ligadas, que combinam com o que a pessoa assiste. Intercala os tipos para variar. */
export function suggestSources(p: Profile, catalog: CatalogSource[], opts: { limit?: number; minScore?: number } = {}): Suggestion[] {
  const { limit = 6, minScore = 0.3 } = opts;
  if (p.signals === 0) return [];
  const maxCat = Math.max(0.0001, ...[...p.categories.values()].map(Math.abs));
  const scored: Suggestion[] = [];
  for (const s of catalog) {
    if (s.subscribed) continue;
    if (s.category === "Em alta") continue; // já aparece no bloco da Comunidade para todos
    const rejected = (p.sources.get(s.id)?.weight ?? 0) < 0;
    if (rejected) continue;
    const catW = s.category ? (p.categories.get(s.category) ?? 0) / maxCat : 0;
    if (catW <= 0 && !s.category) continue;
    const { raw, best } = match(`${s.title} ${s.category ?? ""}`, p);
    const termPart = raw > 0 ? 1 - Math.exp(-raw / 4) : 0;
    let score = Math.max(0, catW) * 0.7 + termPart * 0.5;
    if (s.lang === "pt") score += 0.15;
    else if (s.lang === "en") score -= 0.15;
    if (score < minScore) continue;
    const from = (best && p.termFrom.get(best)) || (s.category ? p.categoryFrom.get(s.category) : undefined);
    if (!from || from === s.title) continue;
    scored.push({ source: s, score, reason: `Porque você assiste ${from}` });
  }
  scored.sort((a, b) => b.score - a.score || a.source.title.localeCompare(b.source.title));
  // Um tipo por vez, para não vir só vídeo.
  const byKind = new Map<string, Suggestion[]>();
  for (const x of scored) byKind.set(x.source.kind, [...(byKind.get(x.source.kind) ?? []), x]);
  const lists = [...byKind.values()].sort((a, b) => b[0].score - a[0].score);
  const out: Suggestion[] = [];
  for (let i = 0; out.length < limit && lists.some((l) => i < l.length); i++) {
    for (const l of lists) if (i < l.length && out.length < limit) out.push(l[i]);
  }
  return out;
}
