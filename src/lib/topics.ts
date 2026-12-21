import type { SupabaseClient } from "@supabase/supabase-js";

export type TopicWeight = -2 | -1 | 1 | 2;
export interface Topic { topic: string; weight: TopicWeight }

export const MAX_TOPICS = 50;
export const WEIGHT_LABEL: Record<TopicWeight, string> = { 2: "muito mais", 1: "mais", [-1]: "menos", [-2]: "nunca mostrar" };

/** Minúsculas, sem acento, espaços normalizados: "Fórmula  1" e "formula 1" são o mesmo assunto. */
export const normalize = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

export function parseTopic(input: unknown): string {
  const t = normalize(String(input ?? ""));
  if (t.length < 2 || t.length > 60) throw new Error("O assunto precisa ter de 2 a 60 caracteres.");
  return t;
}

export function parseWeight(input: unknown): TopicWeight {
  const w = Number(input);
  if (w !== -2 && w !== -1 && w !== 1 && w !== 2) throw new Error("O peso deve ser 2 (muito mais), 1 (mais), -1 (menos) ou -2 (nunca mostrar).");
  return w;
}

/** O assunto aparece como palavra(s) inteira(s): "ia" não casa com "polícia". */
export function matchesTopic(haystackNormalized: string, topic: string): boolean {
  const esc = topic.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^a-z0-9])${esc}([^a-z0-9]|$)`).test(haystackNormalized);
}

/** Ajuste de nota de um item pelos assuntos; `blocked` tira o item do feed. */
/** soft: não esconde (usado na Comunidade, onde quero ver tudo); o assunto "nunca mostrar" só rebaixa o item. */
export function topicEffect(text: string, topics: Topic[], soft = false): { delta: number; blocked: boolean } {
  if (topics.length === 0) return { delta: 0, blocked: false };
  const h = normalize(text);
  let delta = 0;
  for (const t of topics) {
    if (!matchesTopic(h, t.topic)) continue;
    if (t.weight === -2 && !soft) return { delta: 0, blocked: true };
    delta += 0.3 * (t.weight === -2 ? -3 : t.weight);
  }
  return { delta: Math.max(-0.9, Math.min(0.9, delta)), blocked: false };
}

export async function loadTopics(db: SupabaseClient, userId: string): Promise<Topic[]> {
  const { data } = await db.from("user_topics").select("topic, weight").eq("user_id", userId).order("updated_at", { ascending: false });
  return (data ?? []).map((r) => ({ topic: r.topic as string, weight: r.weight as TopicWeight }));
}

export async function saveTopic(db: SupabaseClient, userId: string, topicIn: unknown, weightIn: unknown): Promise<Topic> {
  const topic = parseTopic(topicIn);
  const weight = parseWeight(weightIn);
  const { data: cur } = await db.from("user_topics").select("topic").eq("user_id", userId);
  const exists = (cur ?? []).some((r) => r.topic === topic);
  if (!exists && (cur ?? []).length >= MAX_TOPICS) throw new Error(`Limite de ${MAX_TOPICS} assuntos. Remova algum antes.`);
  const { error } = await db.from("user_topics").upsert({ user_id: userId, topic, weight, updated_at: new Date().toISOString() }, { onConflict: "user_id,topic" });
  if (error) throw new Error("Não foi possível salvar o assunto.");
  return { topic, weight };
}

export async function deleteTopic(db: SupabaseClient, userId: string, topicIn: unknown): Promise<void> {
  const { error } = await db.from("user_topics").delete().eq("user_id", userId).eq("topic", parseTopic(topicIn));
  if (error) throw new Error("Não foi possível remover o assunto.");
}
