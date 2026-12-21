import type { ItemKind } from "./ingest/types";
import { BASE_WEIGHTS, interestEffect, LONG_SEC, type Profile, type Weights } from "./interest";
import { topicEffect, type Topic } from "./topics";

export interface Candidate {
  id: string;
  sourceId: string;
  kind: ItemKind;
  publishedAt: string;
  /** Título, resumo e fonte juntos: é onde os assuntos do usuário são procurados. */
  text?: string;
  /** Só o título: serve para achar a mesma história em várias fontes. */
  title?: string;
  /** Categoria da fonte (ex.: "Fé"): entra no perfil de interesse. */
  category?: string | null;
  durationSec?: number | null;
}

export interface ItemState {
  liked: -1 | 0 | 1;
  saved: boolean;
  progressPct: number;
}

export interface RankContext {
  now: Date;
  states: Map<string, ItemState>;
  /** Afinidade por fonte: soma de curtidas (+1) e rejeições (-1) dos itens dela. */
  sourceAffinity: Map<string, number>;
  /** Muda por dia: a variedade muda, mas a ordem não pula a cada recarga. */
  daySeed: string;
  /** Assuntos que o usuário pediu para ver mais ou menos. */
  topics?: Topic[];
  /** Fontes diferentes que cobrem a mesma história (só notícias): quanto mais gente cobre, mais importante. */
  coverage?: Map<string, number>;
  /** O que a pessoa assiste (aprendido do histórico): sobe ou desce itens parecidos, sem esconder nada. */
  interest?: Profile;
  /** Pesos aprendidos (recência, afinidade, interesse, duração). Sem eles valem os padrões. */
  weights?: Weights;
  /** Liga a mistura final: exploração (~15%) e diversificação (fonte e tipo). Só o Início e o /feed usam. */
  mix?: boolean;
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/** Hash estável em [0, 1). */
export function seeded(key: string): number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  return ((h >>> 0) % 10_000) / 10_000;
}

export function affinityFromStates(
  items: { id: string; sourceId: string }[],
  states: Map<string, ItemState>,
): Map<string, number> {
  const out = new Map<string, number>();
  for (const it of items) {
    const s = states.get(it.id);
    if (s && s.liked !== 0) out.set(it.sourceId, (out.get(it.sourceId) ?? 0) + s.liked);
  }
  return out;
}

const STOP = new Set("para como mais sobre apos pelo pela pelos pelas entre contra desde sendo foram sera seus suas esse essa esta este isso aqui onde quando quem qual quais ainda tambem depois antes ate com sem por que uma uns umas dos das nos nas the and for with from that this have has are was will after over into about".split(" "));
const tokens = (t: string) =>
  new Set(t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").split(/[^a-z0-9]+/).filter((w) => w.length > 3 && !STOP.has(w)));

/** Para cada notícia, em quantas fontes diferentes a mesma história aparece (título parecido). */
export function storyCoverage(items: { id: string; sourceId: string; kind: ItemKind; title?: string }[]): Map<string, number> {
  const news = items.filter((i) => i.kind === "news" && i.title).map((i) => ({ i, t: tokens(i.title!) }));
  const out = new Map<string, number>();
  for (const a of news) {
    const sources = new Set<string>([a.i.sourceId]);
    for (const b of news) {
      if (a === b || sources.has(b.i.sourceId)) continue;
      let shared = 0;
      for (const w of a.t) if (b.t.has(w)) shared++;
      if (shared >= 3 && shared / Math.min(a.t.size, b.t.size) >= 0.5) sources.add(b.i.sourceId);
    }
    out.set(a.i.id, sources.size);
  }
  return out;
}

/** Sinais de que o item é secundário: opinião, vídeo curto, coluna. */
function lowSignal(c: Candidate): number {
  const t = c.title ?? "";
  let p = 0;
  if (/^(opini[aã]o|coluna|artigo|editorial)\b/i.test(t)) p += 0.35;
  if (c.kind === "video" && /#shorts?\b/i.test(t)) p += 0.6;
  return p;
}

export function score(c: Candidate, ctx: RankContext): number {
  const ageH = Math.max(0, (ctx.now.getTime() - new Date(c.publishedAt).getTime()) / 3_600_000);
  const recency = Math.exp(-ageH / 36);
  const affinity = clamp(ctx.sourceAffinity.get(c.sourceId) ?? 0, -3, 3) / 3;
  const explore = seeded(c.id + ctx.daySeed) * 0.25; // descoberta: empurra itens fora do padrão
  const s = ctx.states.get(c.id);
  const covered = clamp(((ctx.coverage?.get(c.id) ?? 1) - 1) * 0.3, 0, 0.9); // 2 fontes +0.3, 4 ou mais +0.9
  const w = ctx.weights ?? BASE_WEIGHTS;
  const long = (c.kind === "video" || c.kind === "podcast") && c.durationSec ? (c.durationSec >= LONG_SEC ? 1 : -1) : 0;
  let v = w.recency * recency + w.affinity * affinity + explore + covered - lowSignal(c) + (c.text ? topicEffect(c.text, ctx.topics ?? [], c.kind === "community").delta : 0) + w.interest * interestEffect(c, ctx.interest) + w.longBias * long;
  if (s) {
    if (s.progressPct >= 100) v -= 0.7; // já concluído
    else if (s.progressPct > 0) v += 0.2; // em andamento: não é "ignorado"
    if (s.liked === 1) v += 0.15;
  }
  return v;
}

/** Remove os rejeitados e ordena do melhor para o pior. */
export function rank<T extends Candidate>(items: T[], ctx: RankContext): T[] {
  return rankWithMeta(items, ctx).items;
}

const TOP = 20;
const EXPLORE_SHARE = 0.15;
const EXPLORE_AT = [4, 10, 16]; // posições (a partir de 0) onde entram os itens de exploração

/** Fora do perfil: não se parece com o que a pessoa assiste e não casa com assunto que ela marcou. */
function outsideProfile(c: Candidate, ctx: RankContext): boolean {
  if (interestEffect(c, ctx.interest) > 0.05) return false;
  return !(c.text && topicEffect(c.text, ctx.topics ?? [], true).delta > 0);
}

/** Mistura final: ~15% de exploração (escolha estável por dia) e diversificação por fonte e por tipo. Não remove nada. */
export function assemble<T extends Candidate>(sorted: T[], ctx: RankContext): { items: T[]; explored: Set<string> } {
  const explored = new Set<string>();
  let list = sorted;
  if (ctx.interest && ctx.interest.signals > 0 && sorted.length >= TOP + 3) {
    const k = Math.min(Math.round(TOP * EXPLORE_SHARE), EXPLORE_AT.length);
    const head = sorted.slice(0, TOP);
    const tail = sorted.slice(TOP);
    const pool = tail.filter((c) => c.kind !== "community" && outsideProfile(c, ctx)).sort((a, b) => seeded(a.id + ctx.daySeed + "x") - seeded(b.id + ctx.daySeed + "x")).slice(0, k);
    if (pool.length > 0) {
      const picked = new Set(pool.map((c) => c.id));
      // Os menos bem colocados da frente cedem a vaga.
      const kept = head.slice(0, TOP - pool.length);
      const dropped = head.slice(TOP - pool.length);
      pool.forEach((c, i) => { explored.add(c.id); kept.splice(Math.min(EXPLORE_AT[i], kept.length), 0, c); });
      list = [...kept, ...dropped, ...tail.filter((c) => !picked.has(c.id))];
    }
  }
  return { items: ctx.mix ? diversify(list) : list, explored };
}

/**
 * Ordem final sem repetição chata: no máximo 2 itens seguidos da mesma fonte e, entre os 6 primeiros,
 * no máximo 3 do mesmo tipo quando houver outros tipos. Segue a ordem original e só adianta o próximo que serve.
 */
export function diversify<T extends Candidate>(list: T[], opts: { maxRun?: number; head?: number; maxKindInHead?: number; window?: number } = {}): T[] {
  const { maxRun = 2, head = 6, maxKindInHead = 3, window = 40 } = opts;
  const rest = [...list];
  const out: T[] = [];
  const kindsLeft = () => new Set(rest.map((c) => c.kind));
  while (rest.length) {
    const run = (() => {
      let n = 0;
      for (let i = out.length - 1; i >= 0 && out[i].sourceId === out[out.length - 1].sourceId; i--) n++;
      return n;
    })();
    const last = out[out.length - 1];
    const countKind = (k: string) => out.filter((c) => c.kind === k).length;
    const okAt = (c: T) => {
      if (last && c.sourceId === last.sourceId && run >= maxRun) return false;
      if (out.length < head && countKind(c.kind) >= maxKindInHead && [...kindsLeft()].some((k) => k !== c.kind && countKind(k) < maxKindInHead)) return false;
      return true;
    };
    const idx = rest.slice(0, window).findIndex(okAt);
    out.push(...rest.splice(idx === -1 ? 0 : idx, 1));
  }
  return out;
}

export interface RankMeta<T> { items: T[]; explored: Set<string> }

export function rankWithMeta<T extends Candidate>(items: T[], ctx: RankContext): RankMeta<T> {
  const sorted = items
    .filter((i) => ctx.states.get(i.id)?.liked !== -1)
    .filter((i) => i.kind === "community" || !i.text || !topicEffect(i.text, ctx.topics ?? []).blocked) // Comunidade mostra tudo; o assunto bloqueado só desce
    .map((i) => ({ i, s: score(i, ctx) }))
    .sort((a, b) => b.s - a.s)
    .map((x) => x.i);
  return assemble(sorted, ctx);
}

/** Monta o briefing: poucos itens, com mistura de tipos. */
export function pickBriefing<T extends Candidate>(ranked: T[], mix: Record<ItemKind, number> = { news: 3, video: 1, podcast: 1, community: 1 }): T[] {
  const left = { ...mix };
  const out: T[] = [];
  for (const it of ranked) {
    if (left[it.kind] > 0) {
      out.push(it);
      left[it.kind]--;
    }
  }
  return out;
}
