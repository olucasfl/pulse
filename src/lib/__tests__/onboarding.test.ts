import { describe, expect, it } from "vitest";
import { DEFAULT_ANSWERS, MAX_SOURCES, briefingMix, pickSources, topicsFor, validateAnswers, type Answers, type CatalogSource } from "../onboarding";

let n = 0;
const s = (kind: CatalogSource["kind"], category: string, lang: "pt" | "en", isDefault = false, title = `${category}-${kind}-${lang}-${n}`): CatalogSource => ({ id: `id${n++}`, kind, title, category, lang, isDefault });
const catalog = [
  ...["Tecnologia", "Ciência", "Games"].flatMap((c) => [s("news", c, "pt", c === "Tecnologia"), s("news", c, "pt"), s("news", c, "en"), s("video", c, "en"), s("podcast", c, "en"), s("community", c, "en")]),
  s("news", "IA", "en"), s("news", "IA", "en"), s("community", "IA", "en"),
  s("news", "Brasil", "pt", true), s("news", "Mundo", "pt", true),
];
const ans = (o: Partial<Answers>): Answers => ({ ...DEFAULT_ANSWERS, ...o });
const byId = new Map(catalog.map((x) => [x.id, x]));
const pick = (a: Answers) => { const r = pickSources(catalog, a); return { ...r, rows: r.ids.map((i) => byId.get(i)!) }; };

describe("pesquisa de preferências", () => {
  it("ignora chaves desconhecidas e aplica padrões", () => {
    const a = validateAnswers({ interests: ["ia", "hack"], formats: [], lang: "xx", volume: 3, avoid: ["crimes", 7] });
    expect(a).toMatchObject({ interests: ["ia"], formats: ["news"], lang: "both", volume: "balanced", avoid: ["crimes"] });
    expect(validateAnswers(null).formats).toEqual(["news"]);
  });
  it("respeita formatos e idioma", () => {
    const { rows } = pick(ans({ interests: ["tecnologia"], formats: ["news"], lang: "pt" }));
    expect(rows.length).toBeGreaterThan(0);
    for (const r of rows.filter((x) => x.category === "Tecnologia")) expect(r).toMatchObject({ kind: "news", lang: "pt" });
  });
  it("preferidas do catálogo vêm primeiro", () => {
    const { rows } = pick(ans({ interests: ["tecnologia"], formats: ["news"], lang: "pt", volume: "light" }));
    expect(rows[0].isDefault).toBe(true);
  });
  it("sem fonte em português completa com inglês e avisa", () => {
    const r = pick(ans({ interests: ["ia"], lang: "pt" }));
    expect(r.rows.some((x) => x.category === "IA")).toBe(true);
    expect(r.notes.join(" ")).toMatch(/IA|Inteligência artificial/);
  });
  it("mais volume, mais fontes; nunca passa do limite e não repete", () => {
    const all = ["tecnologia", "ciencia", "games", "ia", "brasil", "mundo"];
    const light = pick(ans({ interests: all, volume: "light" })).ids.length;
    const full = pick(ans({ interests: all, volume: "full" })).ids;
    expect(full.length).toBeGreaterThan(light);
    expect(full.length).toBeLessThanOrEqual(MAX_SOURCES);
    expect(new Set(full).size).toBe(full.length);
  });
  it("sem nada escolhido ainda entrega um mínimo de fontes iniciais", () => {
    const r = pick(ans({}));
    expect(r.ids.length).toBe(catalog.filter((x) => x.isDefault).length);
    expect(r.rows.every((x) => x.isDefault)).toBe(true);
  });
  it("hobby só soma categoria que o interesse ainda não cobriu", () => {
    const only = pick(ans({ interests: ["games"], volume: "light" })).ids;
    const both = pick(ans({ interests: ["games"], hobbies: ["videogame"], volume: "light" })).ids;
    expect(both).toEqual(only);
  });
  it("o que o usuário não quer ver vence o que ele gosta", () => {
    const t = topicsFor(ans({ interests: ["esportes"], hobbies: ["futebol"], avoid: ["futebol", "celebridades"] }));
    expect(t.find((x) => x.topic === "futebol")!.weight).toBe(-2);
    expect(t.find((x) => x.topic === "esporte")!.weight).toBe(1);
    expect(t.filter((x) => x.weight === -2).length).toBe(5);
  });
  it("mistura do briefing: padrão igual ao antigo, respeita formatos e volume", () => {
    expect(briefingMix(null)).toEqual({ news: 3, video: 1, podcast: 1, community: 1 });
    expect(briefingMix({ formats: ["news"], volume: "light" })).toEqual({ news: 4, video: 0, podcast: 0, community: 0 });
    const full = briefingMix({ formats: ["news", "video", "podcast", "community"], volume: "full" });
    expect(Object.values(full).reduce((x, y) => x + y, 0)).toBe(9);
    expect(Math.min(...Object.values(full))).toBeGreaterThanOrEqual(1);
  });
});
