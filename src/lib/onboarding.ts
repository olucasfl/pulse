import type { ItemKind } from "./ingest/types";
import type { Topic } from "./topics";

export type Lang = "pt" | "en" | "both";
export type Volume = "light" | "balanced" | "full";

export type AgeBand = "18-24" | "25-34" | "35-49" | "50+";
export type Goal = "informar" | "aprender" | "relaxar" | "carreira";

export interface Answers {
  /** Faixa de idade (opcional). Guardamos só a faixa, nunca a data de nascimento. */
  age: AgeBand | null;
  goals: Goal[];
  /** Recortes dentro dos assuntos (ver SUBS). */
  subs: string[];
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

export interface Sub { key: string; label: string; topics: string[]; /** Categorias extras do catálogo que esse recorte puxa. */ cats?: string[] }

/** Recortes por assunto: é o que permite "gosto de tecnologia, mas quero big techs e bolsa, não celular". */
export const SUBS: Record<string, Sub[]> = {
  tecnologia: [
    { key: "tec.bigtech", label: "Big techs e bolsa (Nvidia, Apple, Google)", topics: ["nvidia", "apple", "google", "microsoft", "meta", "amazon", "tesla", "big tech"], cats: ["Economia"] },
    { key: "tec.gadgets", label: "Celulares e gadgets", topics: ["celular", "smartphone", "iphone", "android", "galaxy", "gadget"] },
    { key: "tec.hardware", label: "PC e hardware", topics: ["placa de video", "processador", "hardware", "notebook", "ssd"] },
    { key: "tec.seguranca", label: "Segurança e privacidade", topics: ["hacker", "vazamento", "golpe", "privacidade", "ciberataque"] },
    { key: "tec.redes", label: "Internet e redes sociais", topics: ["tiktok", "instagram", "whatsapp", "youtube", "redes sociais"] },
  ],
  ia: [
    { key: "ia.modelos", label: "Novos modelos e ferramentas", topics: ["chatgpt", "openai", "gemini", "claude", "anthropic", "modelo de ia"] },
    { key: "ia.negocios", label: "IA no trabalho e nos negócios", topics: ["nvidia", "investimento", "empresa", "startup", "agentes"], cats: ["Economia"] },
    { key: "ia.regras", label: "Regulação e ética", topics: ["regulacao", "etica", "direitos autorais", "lei"] },
  ],
  programacao: [
    { key: "prog.web", label: "Web e front-end", topics: ["javascript", "typescript", "react", "css", "next.js"] },
    { key: "prog.back", label: "Back-end e infraestrutura", topics: ["python", "node", "cloud", "docker", "banco de dados"] },
    { key: "prog.carreira", label: "Carreira de dev", topics: ["vaga", "carreira", "salario", "entrevista"] },
    { key: "prog.oss", label: "Open source", topics: ["open source", "github", "linux"] },
  ],
  economia: [
    { key: "eco.bolsa", label: "Bolsa e mercado (Ibovespa, dólar, Nvidia)", topics: ["bolsa", "ibovespa", "dolar", "acoes", "nvidia", "wall street"] },
    { key: "eco.invest", label: "Investimentos pessoais", topics: ["investimento", "renda fixa", "tesouro", "bitcoin", "fii", "dividendos"] },
    { key: "eco.brasil", label: "Economia do Brasil", topics: ["selic", "juros", "inflacao", "pib", "copom"] },
    { key: "eco.empresas", label: "Empresas e startups", topics: ["startup", "empresa", "fusao", "ipo", "lucro"] },
  ],
  mundo: [
    { key: "mun.guerra", label: "Guerras e geopolítica", topics: ["guerra", "ucrania", "gaza", "israel", "otan", "russia", "china"] },
    { key: "mun.eua", label: "Estados Unidos", topics: ["trump", "eua", "estados unidos", "casa branca"] },
    { key: "mun.clima", label: "Clima e meio ambiente", topics: ["clima", "aquecimento global", "cop30", "desmatamento"] },
  ],
  brasil: [
    { key: "bra.politica", label: "Política nacional", topics: ["governo", "congresso", "stf", "lula", "politica"] },
    { key: "bra.cidades", label: "Cidades e segurança pública", topics: ["policia", "cidade", "transito", "chuva"] },
    { key: "bra.dia", label: "Dia a dia: consumo, trabalho e impostos", topics: ["imposto", "emprego", "inss", "salario minimo", "preco"] },
  ],
  ciencia: [
    { key: "cie.espaco", label: "Espaço e astronomia", topics: ["espaco", "nasa", "astronomia", "planeta", "telescopio", "spacex"] },
    { key: "cie.corpo", label: "Corpo humano e cérebro", topics: ["cerebro", "medicina", "vacina", "genetica"] },
    { key: "cie.natureza", label: "Natureza e animais", topics: ["animais", "natureza", "biologia", "oceano"] },
    { key: "cie.historia", label: "História e arqueologia", topics: ["historia", "arqueologia", "antigo", "descoberta"] },
  ],
  games: [
    { key: "gam.lanc", label: "Lançamentos e reviews", topics: ["lancamento", "review", "trailer", "gameplay"] },
    { key: "gam.plat", label: "Consoles e PC", topics: ["playstation", "xbox", "nintendo", "steam", "switch"] },
    { key: "gam.esports", label: "E-sports", topics: ["esports", "campeonato", "cs2", "valorant", "league of legends"] },
  ],
  esportes: [
    { key: "esp.fut", label: "Futebol", topics: ["futebol", "brasileirao", "libertadores", "copa do mundo", "selecao"] },
    { key: "esp.f1", label: "Fórmula 1", topics: ["formula 1", "f1", "grande premio"] },
    { key: "esp.outros", label: "NBA, UFC e outros", topics: ["nba", "ufc", "tenis", "olimpiadas"] },
  ],
  saude: [
    { key: "sau.treino", label: "Treino e corrida", topics: ["treino", "corrida", "academia", "musculacao"] },
    { key: "sau.alim", label: "Alimentação", topics: ["alimentacao", "dieta", "nutricao", "emagrecer"] },
    { key: "sau.mente", label: "Saúde mental e sono", topics: ["saude mental", "ansiedade", "terapia", "sono"] },
    { key: "sau.estudos", label: "Medicina e pesquisas", topics: ["estudo", "medicina", "tratamento", "cancer"] },
  ],
  cultura: [
    { key: "cul.filmes", label: "Filmes e séries", topics: ["filme", "serie", "netflix", "streaming", "oscar"] },
    { key: "cul.musica", label: "Música", topics: ["musica", "show", "album", "turne"] },
    { key: "cul.livros", label: "Livros", topics: ["livro", "literatura", "autor"] },
    { key: "cul.historia", label: "História e curiosidades", topics: ["historia", "curiosidade", "segunda guerra"] },
  ],
  fe: [
    { key: "fe.igreja", label: "Notícias da Igreja", topics: ["igreja", "papa", "vaticano", "bispo"] },
    { key: "fe.reflexao", label: "Reflexões e palavra do dia", topics: ["biblia", "evangelho", "reflexao", "oracao"] },
  ],
};
const ALL_SUBS = Object.values(SUBS).flat();

export const AGE_BANDS: { key: AgeBand; label: string }[] = [
  { key: "18-24", label: "18 a 24" },
  { key: "25-34", label: "25 a 34" },
  { key: "35-49", label: "35 a 49" },
  { key: "50+", label: "50 ou mais" },
];

/**
 * Sugestões por faixa de idade. São hipóteses minhas (o que costuma interessar a cada fase), não um estudo:
 * só pré-marcam opções que a pessoa pode desmarcar, e o que ela escolher sempre vence.
 */
export const AGE_PRIORS: Record<AgeBand, { interests: string[]; topics: string[] }> = {
  "18-24": { interests: ["games", "tecnologia", "ia", "cultura", "emalta"], topics: ["carreira", "estagio", "faculdade", "enem"] },
  "25-34": { interests: ["tecnologia", "economia", "ia", "mundo", "saude"], topics: ["carreira", "investimento", "imovel", "salario"] },
  "35-49": { interests: ["brasil", "mundo", "economia", "saude", "esportes"], topics: ["financiamento", "previdencia", "educacao", "familia"] },
  "50+": { interests: ["brasil", "mundo", "saude", "economia", "fe"], topics: ["aposentadoria", "previdencia", "inss", "saude"] },
};

export const GOALS: { key: Goal; label: string; hint: string; interests: string[]; topics: string[]; mix: Partial<Record<ItemKind, number>> }[] = [
  { key: "informar", label: "Me manter informado, rápido", hint: "As principais notícias do dia, sem enrolação", interests: ["brasil", "mundo", "economia"], topics: [], mix: { news: 1 } },
  { key: "aprender", label: "Aprender coisas novas", hint: "Vídeos e podcasts que explicam o mundo", interests: ["ciencia", "cultura"], topics: ["curiosidade", "descoberta"], mix: { video: 1, podcast: 1 } },
  { key: "relaxar", label: "Relaxar e me distrair", hint: "Conversas, cultura e um pouco de tudo", interests: ["cultura", "games"], topics: [], mix: { video: 1, community: 1 } },
  { key: "carreira", label: "Evoluir na carreira", hint: "Tecnologia, mercado e negócios", interests: ["tecnologia", "economia", "programacao"], topics: ["carreira", "mercado de trabalho"], mix: { news: 1, podcast: 1 } },
];

/** Assuntos que pré-marcamos para a pessoa a partir da idade e dos objetivos (ela pode desmarcar). */
export function suggestInterests(age: AgeBand | null, goals: Goal[]): string[] {
  const out: string[] = [];
  for (const g of goals) for (const k of GOALS.find((x) => x.key === g)?.interests ?? []) if (!out.includes(k)) out.push(k);
  for (const k of age ? AGE_PRIORS[age].interests : []) if (!out.includes(k)) out.push(k);
  return out.slice(0, 6);
}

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
  { key: "community", label: "Comunidade", hint: "O que o pessoal está falando: Google Em alta, Reddit, Mastodon" },
];

export const LANGS: { key: Lang; label: string; hint: string }[] = [
  { key: "pt", label: "Só português", hint: "Se faltar fonte em português num assunto, eu aviso e completo com inglês" },
  { key: "both", label: "Português primeiro, com algum inglês", hint: "A maioria em português; o inglês entra só onde o conteúdo em português é fraco" },
  { key: "en", label: "Prefiro inglês", hint: "Fontes internacionais" },
];

export const VOLUMES: { key: Volume; label: string; hint: string }[] = [
  { key: "light", label: "Poucas e boas", hint: "Briefing curto e poucas fontes por assunto" },
  { key: "balanced", label: "Equilibrado", hint: "O padrão: o suficiente para não faltar nem sobrar" },
  { key: "full", label: "Muita coisa", hint: "Briefing maior e mais fontes por assunto" },
];

export const DEFAULT_ANSWERS: Answers = { age: null, goals: [], subs: [], interests: [], hobbies: [], formats: ["news", "video", "podcast", "community"], lang: "both", volume: "balanced", avoid: [] };

const ALL_KINDS: ItemKind[] = ["news", "video", "podcast", "community"];

/** Aceita só chaves conhecidas: o que vem do navegador nunca é confiável. */
export function validateAnswers(input: unknown): Answers {
  const o = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const pick = (v: unknown, valid: string[]) => [...new Set(Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && valid.includes(x)) : [])];
  const formats = pick(o.formats, ALL_KINDS) as ItemKind[];
  return {
    age: AGE_BANDS.find((b) => b.key === o.age)?.key ?? null,
    goals: pick(o.goals, GOALS.map((g) => g.key)) as Goal[],
    subs: pick(o.subs, ALL_SUBS.map((x) => x.key)),
    interests: pick(o.interests, INTERESTS.map((x) => x.key)),
    hobbies: pick(o.hobbies, HOBBIES.map((x) => x.key)),
    formats: formats.length ? formats : ["news"],
    lang: (["pt", "en", "both"] as const).find((l) => l === o.lang) ?? "both",
    volume: (["light", "balanced", "full"] as const).find((v) => v === o.volume) ?? "balanced",
    avoid: pick(o.avoid, AVOID.map((x) => x.key)),
  };
}

export interface CatalogSource { id: string; kind: ItemKind; title: string; category: string | null; lang: "pt" | "en" | null; isDefault: boolean }

const PER_INTEREST: Record<Volume, number> = { light: 2, balanced: 3, full: 5 };
export const MAX_SOURCES = 24;
const MIN_SOURCES = 6;
/** Padrão de escolha por tipo: notícias pesam mais que o resto. */
const KIND_CYCLE: ItemKind[] = ["video", "podcast", "news", "community"];
const LANG_NAME = { pt: "português", en: "inglês" } as const;

/** Escolhe as fontes do catálogo a partir das respostas. Puro: não toca em banco nem rede. */
export function pickSources(catalog: CatalogSource[], a: Answers): { ids: string[]; notes: string[] } {
  const kinds = new Set(a.formats);
  const chosen = new Set<string>();
  const order: string[] = [];
  const notes: string[] = [];
  const add = (id: string) => { if (!chosen.has(id)) { chosen.add(id); order.push(id); } };

  const rank = (s: CatalogSource, prefer: "pt" | "en" | null) =>
    [s.isDefault ? 0 : 1, prefer && s.lang !== prefer ? 1 : 0, (s.title.startsWith("Google Notícias") ? "~" : "") + s.title] as const;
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
    let taken = 0, guard = 0, english = 0;
    const maxEn = a.lang === "both" ? Math.floor(budget / 3) : Infinity; // "português primeiro": inglês é minoria
    while (taken < budget && guard++ < 500) {
      let progressed = false;
      for (const k of KIND_CYCLE) {
        const next = lists.get(k)?.shift();
        if (!next) continue;
        progressed = true;
        if (next.lang === "en" && english >= maxEn) continue;
        if (!chosen.has(next.id)) { add(next.id); taken++; if (next.lang === "en") english++; }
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
  for (const sub of ALL_SUBS.filter((x) => a.subs.includes(x.key))) {
    for (const c of sub.cats ?? []) if (!covered.has(c)) { fill(c, 2, c, false); covered.add(c); }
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
  const like = (t: string) => { if (!map.has(t)) map.set(t, 1); };
  const picked = ALL_SUBS.filter((x) => a.subs.includes(x.key));
  for (const sub of picked) for (const t of sub.topics) like(t); // o recorte escolhido pesa mais: entra primeiro
  const subOf = new Set(Object.entries(SUBS).filter(([, v]) => v.some((x) => a.subs.includes(x.key))).map(([k]) => k));
  for (const key of a.interests) if (!subOf.has(key)) for (const t of INTERESTS.find((x) => x.key === key)!.topics) like(t);
  for (const key of a.hobbies) for (const t of HOBBIES.find((x) => x.key === key)!.topics) like(t);
  for (const g of a.goals) for (const t of GOALS.find((x) => x.key === g)?.topics ?? []) like(t);
  for (const t of a.age ? AGE_PRIORS[a.age].topics : []) like(t);
  for (const key of a.avoid) for (const t of AVOID.find((x) => x.key === key)!.topics) map.set(t, -2); // o que não quer vence sempre
  const all = [...map].map(([topic, weight]) => ({ topic, weight }));
  const avoid = all.filter((t) => t.weight === -2), liked = all.filter((t) => t.weight === 1);
  return [...avoid, ...liked].slice(0, max);
}

const MIX_TOTAL: Record<Volume, number> = { light: 4, balanced: 6, full: 9 };
const MIX_WEIGHT: Record<ItemKind, number> = { news: 2, video: 2, podcast: 2, community: 1 };

/** Quantos itens de cada tipo entram no briefing do dia. */
export function briefingMix(p: { formats?: ItemKind[]; volume?: Volume; goals?: Goal[] } | null): Record<ItemKind, number> {
  const weight: Record<ItemKind, number> = { ...MIX_WEIGHT };
  for (const g of p?.goals ?? []) for (const [k, v] of Object.entries(GOALS.find((x) => x.key === g)?.mix ?? {})) weight[k as ItemKind] += v ?? 0;
  const formats = p?.formats?.length ? p.formats : ALL_KINDS;
  const total = MIX_TOTAL[p?.volume ?? "balanced"];
  const sum = formats.reduce((n, k) => n + weight[k], 0);
  const out: Record<ItemKind, number> = { news: 0, video: 0, podcast: 0, community: 0 };
  const rest = formats.map((k) => { const exact = (total * weight[k]) / sum; out[k] = Math.floor(exact); return { k, frac: exact - out[k] }; });
  let left = total - formats.reduce((n, k) => n + out[k], 0);
  for (const { k } of rest.sort((x, y) => y.frac - x.frac)) { if (left-- > 0) out[k]++; }
  for (const k of formats) if (out[k] === 0 && total >= formats.length) {
    const donor = formats.reduce((m, x) => (out[x] > out[m] ? x : m), formats[0]);
    out[donor]--; out[k] = 1;
  }
  return out;
}
