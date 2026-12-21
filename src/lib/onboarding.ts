import type { ItemKind } from "./ingest/types";
import type { Topic } from "./topics";

export type Lang = "pt" | "en" | "both";
export type Volume = "light" | "balanced" | "full";

export interface Answers {
  interests: string[];
  hobbies: string[];
  formats: ItemKind[];
  lang: Lang;
  volume: Volume;
  avoid: string[];
}

export interface Option { key: string; label: string; hint?: string; categories: string[]; topics: string[] }

/** Categorias são as do catálogo (supabase/seed.sql). Assuntos são palavras procuradas no título e no resumo. */
export const INTERESTS: Option[] = [
  { key: "brasil", label: "Brasil", hint: "Política, cidades e o dia a dia do país", categories: ["Brasil"], topics: [] },
  { key: "mundo", label: "Mundo", hint: "Internacional", categories: ["Mundo"], topics: [] },
  { key: "economia", label: "Economia e negócios", categories: ["Economia"], topics: [] },
  { key: "tecnologia", label: "Tecnologia", categories: ["Tecnologia"], topics: ["tecnologia"] },
  { key: "ia", label: "Inteligência artificial", categories: ["IA"], topics: ["inteligencia artificial", "ia", "chatgpt"] },
  { key: "programacao", label: "Programação", categories: ["Programação"], topics: ["programacao", "software"] },
  { key: "ciencia", label: "Ciência e espaço", categories: ["Ciência"], topics: ["ciencia", "espaco"] },
  { key: "saude", label: "Saúde e bem-estar", categories: ["Saúde"], topics: ["saude"] },
  { key: "esportes", label: "Esportes", categories: ["Esportes"], topics: ["esporte"] },
  { key: "games", label: "Games", categories: ["Games"], topics: ["games", "jogo"] },
  { key: "cultura", label: "Cinema, séries e cultura", categories: ["Cultura"], topics: ["cinema", "serie"] },
  { key: "fe", label: "Fé e espiritualidade", categories: ["Fé"], topics: ["fe", "espiritualidade"] },
  { key: "emalta", label: "O que está em alta agora", hint: "Assuntos do momento nas redes", categories: ["Em alta"], topics: [] },
];

export const HOBBIES: Option[] = [
  { key: "videogame", label: "Jogar videogame", categories: ["Games"], topics: ["videogame", "games"] },
  { key: "futebol", label: "Futebol", categories: ["Esportes"], topics: ["futebol"] },
  { key: "leitura", label: "Ler e escrever", categories: ["Cultura"], topics: ["livro", "literatura"] },
  { key: "cinema", label: "Filmes e séries", categories: ["Cultura"], topics: ["filme", "serie", "cinema"] },
  { key: "musica", label: "Música", categories: ["Cultura"], topics: ["musica", "show"] },
  { key: "codar", label: "Programar projetos próprios", categories: ["Programação"], topics: ["open source", "programacao"] },
  { key: "design", label: "Design e fotografia", categories: [], topics: ["design", "fotografia"] },
  { key: "viagem", label: "Viajar", categories: [], topics: ["viagem", "turismo"] },
  { key: "culinaria", label: "Cozinhar", categories: [], topics: ["receita", "culinaria"] },
  { key: "fitness", label: "Treino e corrida", categories: ["Saúde"], topics: ["treino", "corrida", "fitness"] },
  { key: "investir", label: "Investimentos", categories: ["Economia"], topics: ["investimento", "bolsa", "bitcoin"] },
  { key: "curiosidades", label: "Curiosidades e descobertas", categories: ["Ciência"], topics: ["curiosidade", "descoberta"] },
  { key: "carros", label: "Carros e motos", categories: [], topics: ["carro", "moto"] },
  { key: "fe", label: "Vida de fé", categories: ["Fé"], topics: ["fe", "espiritualidade"] },
];

/** Assuntos que o usuário não quer ver: somem do feed de vez (peso -2). */
export const AVOID: { key: string; label: string; topics: string[] }[] = [
  { key: "celebridades", label: "Celebridades e fofoca", topics: ["celebridade", "famosos", "fofoca", "reality"] },
  { key: "crimes", label: "Crimes e tragédias", topics: ["assassinato", "homicidio", "chacina", "tragedia"] },
  { key: "politica", label: "Política partidária", topics: ["politica", "eleicao", "partido", "senado", "congresso"] },
  { key: "futebol", label: "Futebol", topics: ["futebol"] },
  { key: "bbb", label: "Reality shows e BBB", topics: ["bbb", "big brother"] },
];

export const FORMATS: { key: ItemKind; label: string; hint: string }[] = [
  { key: "news", label: "Notícias", hint: "Sites e portais" },
  { key: "video", label: "Vídeos", hint: "Canais do YouTube" },
  { key: "podcast", label: "Podcasts", hint: "Episódios em áudio" },
  { key: "community", label: "Conversas", hint: "Reddit, Hacker News, Mastodon e outras comunidades" },
];

export const LANGS: { key: Lang; label: string; hint: string }[] = [
  { key: "pt", label: "Só português", hint: "Se faltar fonte em português num assunto, eu aviso e completo com inglês" },
  { key: "both", label: "Português e inglês", hint: "Mais variedade, principalmente em tecnologia e ciência" },
  { key: "en", label: "Prefiro inglês", hint: "Fontes internacionais" },
];

export const VOLUMES: { key: Volume; label: string; hint: string }[] = [
  { key: "light", label: "Poucas e boas", hint: "Briefing curto e poucas fontes por assunto" },
  { key: "balanced", label: "Equilibrado", hint: "O padrão: o suficiente para não faltar nem sobrar" },
  { key: "full", label: "Muita coisa", hint: "Briefing maior e mais fontes por assunto" },
];

export const DEFAULT_ANSWERS: Answers = { interests: [], hobbies: [], formats: ["news", "video", "podcast", "community"], lang: "both", volume: "balanced", avoid: [] };

const ALL_KINDS: ItemKind[] = ["news", "video", "podcast", "community"];

/** Aceita só chaves conhecidas: o que vem do navegador nunca é confiável. */
export function validateAnswers(input: unknown): Answers {
  const o = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const pick = (v: unknown, valid: string[]) => [...new Set(Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && valid.includes(x)) : [])];
  const formats = pick(o.formats, ALL_KINDS) as ItemKind[];
  return {
    interests: pick(o.interests, INTERESTS.map((x) => x.key)),
    hobbies: pick(o.hobbies, HOBBIES.map((x) => x.key)),
    formats: formats.length ? formats : ["news"],
    lang: (["pt", "en", "both"] as const).find((l) => l === o.lang) ?? "both",
    volume: (["light", "balanced", "full"] as const).find((v) => v === o.volume) ?? "balanced",
    avoid: pick(o.avoid, AVOID.map((x) => x.key)),
  };
}

export interface CatalogSource { id: string; kind: ItemKind; title: string; category: string | null; lang: "pt" | "en" | null; isDefault: boolean }

const PER_INTEREST: Record<Volume, number> = { light: 4, balanced: 6, full: 10 };
export const MAX_SOURCES = 40;
const MIN_SOURCES = 6;
/** Padrão de escolha por tipo: notícias pesam mais que o resto. */
const KIND_CYCLE: ItemKind[] = ["news", "news", "video", "podcast", "community"];
const LANG_NAME = { pt: "português", en: "inglês" } as const;

/** Escolhe as fontes do catálogo a partir das respostas. Puro: não toca em banco nem rede. */
export function pickSources(catalog: CatalogSource[], a: Answers): { ids: string[]; notes: string[] } {
  const kinds = new Set(a.formats);
  const chosen = new Set<string>();
  const order: string[] = [];
  const notes: string[] = [];
  const add = (id: string) => { if (!chosen.has(id)) { chosen.add(id); order.push(id); } };

  const rank = (s: CatalogSource, prefer: "pt" | "en" | null) =>
    [s.isDefault ? 0 : 1, prefer && s.lang !== prefer ? 1 : 0, s.title] as const;
  const byRank = (prefer: "pt" | "en" | null) => (x: CatalogSource, y: CatalogSource) => {
    const [a1, a2, a3] = rank(x, prefer), [b1, b2, b3] = rank(y, prefer);
    return a1 - b1 || a2 - b2 || a3.localeCompare(b3, "pt");
  };

  const fill = (category: string, budget: number, label: string, warn: boolean) => {
    const inCat = catalog.filter((s) => s.category === category && kinds.has(s.kind));
    const want = a.lang === "both" ? null : a.lang;
    let pool = want ? inCat.filter((s) => s.lang === want) : inCat;
    if (want && pool.length < 2 && inCat.length > pool.length) {
      pool = inCat; // melhor completar com o outro idioma do que ficar sem nada
      if (warn) notes.push(`Poucas fontes em ${LANG_NAME[want]} para ${label}: completei com ${LANG_NAME[want === "pt" ? "en" : "pt"]}.`);
    }
    const lists = new Map<ItemKind, CatalogSource[]>();
    for (const k of kinds) lists.set(k, pool.filter((s) => s.kind === k).sort(byRank(want ?? "pt")));
    let taken = 0, guard = 0;
    while (taken < budget && guard++ < 500) {
      let progressed = false;
      for (const k of KIND_CYCLE) {
        const next = lists.get(k)?.shift();
        if (!next) continue;
        progressed = true;
        if (!chosen.has(next.id)) { add(next.id); taken++; }
        if (taken >= budget) break;
      }
      if (!progressed) break;
    }
    if (inCat.length === 0 && warn) notes.push(`Ainda não tenho fontes de ${label} nos formatos que você escolheu.`);
  };

  const N = PER_INTEREST[a.volume];
  const covered = new Set<string>();
  for (const key of a.interests) {
    const o = INTERESTS.find((x) => x.key === key)!;
    for (const c of o.categories) { fill(c, N, o.label, true); covered.add(c); }
  }
  for (const key of a.hobbies) {
    const o = HOBBIES.find((x) => x.key === key)!;
    for (const c of o.categories) if (!covered.has(c)) { fill(c, Math.max(2, Math.ceil(N / 2)), o.label, false); covered.add(c); }
  }

  if (order.length < MIN_SOURCES) {
    const starters = catalog.filter((s) => s.isDefault && kinds.has(s.kind) && (a.lang === "both" || s.lang === a.lang)).sort(byRank(a.lang === "both" ? "pt" : a.lang));
    for (const s of starters) { if (order.length >= MIN_SOURCES) break; add(s.id); }
    for (const s of catalog.filter((x) => x.isDefault)) { if (order.length >= MIN_SOURCES) break; add(s.id); }
  }
  return { ids: order.slice(0, MAX_SOURCES), notes };
}

/** Assuntos com peso: o que o usuário gosta (+1) e o que não quer ver (-2, que vence). */
export function topicsFor(a: Answers, max = 50): Topic[] {
  const map = new Map<string, Topic["weight"]>();
  for (const key of a.interests) for (const t of INTERESTS.find((x) => x.key === key)!.topics) map.set(t, 1);
  for (const key of a.hobbies) for (const t of HOBBIES.find((x) => x.key === key)!.topics) map.set(t, 1);
  for (const key of a.avoid) for (const t of AVOID.find((x) => x.key === key)!.topics) map.set(t, -2);
  const all = [...map].map(([topic, weight]) => ({ topic, weight }));
  const avoid = all.filter((t) => t.weight === -2), like = all.filter((t) => t.weight === 1);
  return [...avoid, ...like].slice(0, max);
}

const MIX_TOTAL: Record<Volume, number> = { light: 4, balanced: 6, full: 9 };
const MIX_WEIGHT: Record<ItemKind, number> = { news: 3, video: 1, podcast: 1, community: 1 };

/** Quantos itens de cada tipo entram no briefing do dia. */
export function briefingMix(p: { formats?: ItemKind[]; volume?: Volume } | null): Record<ItemKind, number> {
  const formats = p?.formats?.length ? p.formats : ALL_KINDS;
  const total = MIX_TOTAL[p?.volume ?? "balanced"];
  const sum = formats.reduce((n, k) => n + MIX_WEIGHT[k], 0);
  const out: Record<ItemKind, number> = { news: 0, video: 0, podcast: 0, community: 0 };
  const rest = formats.map((k) => { const exact = (total * MIX_WEIGHT[k]) / sum; out[k] = Math.floor(exact); return { k, frac: exact - out[k] }; });
  let left = total - formats.reduce((n, k) => n + out[k], 0);
  for (const { k } of rest.sort((x, y) => y.frac - x.frac)) { if (left-- > 0) out[k]++; }
  for (const k of formats) if (out[k] === 0 && total >= formats.length) {
    const donor = formats.reduce((m, x) => (out[x] > out[m] ? x : m), formats[0]);
    out[donor]--; out[k] = 1;
  }
  return out;
}
