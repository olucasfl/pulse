import type { ItemKind } from "./ingest/types";
import { topicEffect, type Topic } from "./topics";

export interface Candidate {
  id: string;
  sourceId: string;
  kind: ItemKind;
  publishedAt: string;
  /** Título, resumo e fonte juntos: é onde os assuntos do usuário são procurados. */
  text?: string;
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

export function score(c: Candidate, ctx: RankContext): number {
  const ageH = Math.max(0, (ctx.now.getTime() - new Date(c.publishedAt).getTime()) / 3_600_000);
  const recency = Math.exp(-ageH / 36);
  const affinity = clamp(ctx.sourceAffinity.get(c.sourceId) ?? 0, -3, 3) / 3;
  const explore = seeded(c.id + ctx.daySeed) * 0.25; // descoberta: empurra itens fora do padrão
  const s = ctx.states.get(c.id);
  let v = recency + 0.45 * affinity + explore + (c.text ? topicEffect(c.text, ctx.topics ?? []).delta : 0);
  if (s) {
    if (s.progressPct >= 100) v -= 0.7; // já concluído
    else if (s.progressPct > 0) v += 0.2; // em andamento: não é "ignorado"
    if (s.liked === 1) v += 0.15;
  }
  return v;
}

/** Remove os rejeitados e ordena do melhor para o pior. */
export function rank<T extends Candidate>(items: T[], ctx: RankContext): T[] {
  return items
    .filter((i) => ctx.states.get(i.id)?.liked !== -1)
    .filter((i) => !i.text || !topicEffect(i.text, ctx.topics ?? []).blocked)
    .map((i) => ({ i, s: score(i, ctx) }))
    .sort((a, b) => b.s - a.s)
    .map((x) => x.i);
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
