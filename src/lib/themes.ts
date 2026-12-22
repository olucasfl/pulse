import { INTERESTS, type Answers } from "./onboarding";
import { THEME_GROUPS } from "./theme-config";
import { normalize, type Topic } from "./topics";

export interface Theme {
  key: string;
  label: string;
  categories: string[];
  terms: string[];
  /** Quanto mais alto, mais à esquerda: assuntos com peso, depois interesses da pesquisa, depois o resto. */
  weight: number;
  /** Onde o tema aparece no painel de filtros. */
  group: ThemeGroupKind;
}

export type ThemeGroupKind = "assuntos" | "interesses" | "categorias";
export const THEME_GROUP_LABELS: Record<ThemeGroupKind, string> = { assuntos: "Seus assuntos", interesses: "Seus interesses", categorias: "Categorias das fontes" };

export interface ThemedItem { title: string; summary?: string | null; sourceTitle: string; sourceCategory?: string | null }

const esc = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// Mesma regra de matchesTopic (palavra inteira, sem acento), compilada uma vez por tema.
const cache = new Map<string, RegExp | null>();
function regexFor(theme: Theme): RegExp | null {
  const id = `${theme.key}|${theme.terms.join(",")}`;
  if (cache.has(id)) return cache.get(id)!;
  const terms = [...new Set(theme.terms.map(normalize).filter(Boolean))];
  const re = terms.length ? new RegExp(`(^|[^a-z0-9])(?:${terms.map(esc).join("|")})([^a-z0-9]|$)`) : null;
  cache.set(id, re);
  return re;
}

/** Um item é do tema se a categoria da fonte está no tema ou se o texto traz algum termo dele. */
export function matchesTheme(item: ThemedItem, theme: Theme): boolean {
  const cat = item.sourceCategory ? normalize(item.sourceCategory) : null;
  if (cat && theme.categories.some((c) => normalize(c) === cat)) return true;
  const re = regexFor(theme);
  return re ? re.test(normalize(`${item.title} ${item.summary ?? ""} ${item.sourceTitle}`)) : false;
}

export const slug = (s: string) => normalize(s).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/**
 * Temas da pessoa: (1) grupos da configuração e interesses da pesquisa, (2) assuntos dela com peso positivo
 * (o texto do assunto é o termo), (3) categorias das fontes ligadas que ainda não viraram tema.
 */
export function buildThemes(opts: { answers: Answers | null; topics: Topic[]; sourceCategories: string[] }): Theme[] {
  const chosen = new Set(opts.answers?.interests ?? []);
  const out = new Map<string, Theme>();
  const covered = new Set<string>();
  const add = (t: Theme) => {
    const k = t.key;
    if (out.has(k)) return;
    out.set(k, t);
    t.categories.forEach((c) => covered.add(normalize(c)));
  };

  for (const g of THEME_GROUPS) add({ key: g.key, label: g.label, categories: g.categories, terms: g.terms, weight: g.interest && chosen.has(g.interest) ? 20 : 10, group: "interesses" });
  for (const i of INTERESTS) {
    if (!chosen.has(i.key)) continue;
    if (THEME_GROUPS.some((g) => g.interest === i.key)) continue;
    add({ key: i.key, label: i.label, categories: i.categories, terms: i.topics, weight: 20, group: "interesses" });
  }
  for (const t of opts.topics) {
    if (t.weight < 1) continue;
    const key = slug(t.topic);
    const existing = out.get(key);
    if (existing) { existing.weight = Math.max(existing.weight, 30 + t.weight); existing.group = "assuntos"; if (!existing.terms.includes(t.topic)) existing.terms = [...existing.terms, t.topic]; continue; }
    add({ key, label: t.topic.charAt(0).toUpperCase() + t.topic.slice(1), categories: [], terms: [t.topic], weight: 30 + t.weight, group: "assuntos" });
  }
  for (const c of new Set(opts.sourceCategories.filter(Boolean))) {
    if (covered.has(normalize(c))) continue;
    add({ key: slug(c), label: c, categories: [c], terms: [], weight: 5, group: "categorias" });
  }
  return [...out.values()].sort((a, b) => b.weight - a.weight || a.label.localeCompare(b.label, "pt"));
}

/** Conta quantos itens cada tema pega (união por item não é necessária: cada tema conta o seu). */
export function themeCounts<T extends ThemedItem & { id: string }>(items: T[], themes: Theme[]): { counts: Map<string, number>; byItem: Map<string, Set<string>> } {
  const counts = new Map<string, number>();
  const byItem = new Map<string, Set<string>>();
  for (const it of items) {
    const set = new Set<string>();
    for (const th of themes) if (matchesTheme(it, th)) { set.add(th.key); counts.set(th.key, (counts.get(th.key) ?? 0) + 1); }
    byItem.set(it.id, set);
  }
  return { counts, byItem };
}

/** Seleção múltipla = união. Sem seleção, tudo passa. */
export const passesThemes = (itemThemes: Set<string> | undefined, selected: string[]) => selected.length === 0 || selected.some((k) => itemThemes?.has(k));

/** Busca livre: todas as palavras da busca precisam aparecer (sem acento, em qualquer parte; "claud" acha "Claude"). `text` já normalizado. */
export function matchesQuery(text: string, query: string): boolean {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  return words.every((w) => text.includes(w));
}

/** Texto de um item preparado para a busca (título, resumo e fonte, sem acento). */
export function searchText(item: ThemedItem): string {
  return normalize(`${item.title} ${item.summary ?? ""} ${item.sourceTitle}`);
}
