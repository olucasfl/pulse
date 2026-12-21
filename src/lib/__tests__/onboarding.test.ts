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
    expect(briefingMix(null)).toEqual({ news: 2, video: 2, podcast: 1, community: 1 });
    expect(briefingMix({ formats: ["news"], volume: "light" })).toEqual({ news: 4, video: 0, podcast: 0, community: 0 });
    const full = briefingMix({ formats: ["news", "video", "podcast", "community"], volume: "full" });
    expect(Object.values(full).reduce((x, y) => x + y, 0)).toBe(9);
    expect(Math.min(...Object.values(full))).toBeGreaterThanOrEqual(1);
  });
});

import { suggestInterests, validateAnswers as va, topicsFor as tf, pickSources as ps, briefingMix as bm, DEFAULT_ANSWERS as DA, SUBS as SB } from "../onboarding";
describe("pesquisa v2: idade, objetivos e recortes", () => {
  it("sugere por objetivo e idade, sem passar de 6, e sem idade não inventa nada", () => {
    expect(suggestInterests(null, [])).toEqual([]);
    const s = suggestInterests("18-24", ["carreira"]);
    expect(s[0]).toBe("tecnologia");
    expect(s.length).toBeLessThanOrEqual(6);
    expect(new Set(s).size).toBe(s.length);
  });
  it("valida idade, objetivos e recortes (só chaves conhecidas)", () => {
    const a = va({ age: "10-12", goals: ["informar", "x"], subs: ["tec.bigtech", "nada"], interests: ["tecnologia"] });
    expect(a.age).toBeNull();
    expect(a.goals).toEqual(["informar"]);
    expect(a.subs).toEqual(["tec.bigtech"]);
    expect(va({ age: "35-49" }).age).toBe("35-49");
  });
  it("recorte escolhido vira assunto e o que a pessoa evita vence", () => {
    const t = tf({ ...DA, interests: ["economia"], subs: ["eco.bolsa"], age: "50+", avoid: ["politica"] });
    expect(t.find((x) => x.topic === "nvidia")?.weight).toBe(1);
    expect(t.find((x) => x.topic === "politica")?.weight).toBe(-2);
    expect(t[0].weight).toBe(-2);
    expect(t.length).toBeLessThanOrEqual(50);
  });
  it("recorte de tecnologia com bolsa puxa fontes de economia", () => {
    const cat = (id: string, category: string, kind: "news" | "video" | "podcast" = "news") => ({ id, kind, title: id, category, lang: "pt" as const, isDefault: false });
    const catalog = [cat("t1", "Tecnologia"), cat("t2", "Tecnologia"), cat("e1", "Economia"), cat("e2", "Economia"), ...["a", "b", "c", "d", "e", "f"].map((x) => cat("d" + x, "Cultura"))];
    const withSub = ps(catalog, { ...DA, interests: ["tecnologia"], subs: ["tec.bigtech"], formats: ["news"], lang: "pt" }).ids;
    const without = ps(catalog, { ...DA, interests: ["tecnologia"], formats: ["news"], lang: "pt" }).ids;
    expect(withSub).toContain("e1");
    expect(without).not.toContain("e1");
  });
  it("objetivos mexem na mistura do briefing e todos os recortes têm chave única", () => {
    expect(bm({ goals: ["aprender"] }).video).toBeGreaterThan(bm({}).video - 1);
    const keys = Object.values(SB).flat().map((x) => x.key);
    expect(new Set(keys).size).toBe(keys.length);
  });
  it("português primeiro: inglês é minoria quando o idioma é 'both'", () => {
    const mk = (i: number, lang: "pt" | "en") => ({ id: `${lang}${i}`, kind: "news" as const, title: `${lang}${i}`, category: "Ciência", lang, isDefault: false });
    const catalog = [...[0, 1, 2, 3, 4, 5].map((i) => mk(i, "en")), ...[0, 1, 2, 3, 4, 5].map((i) => mk(i, "pt"))];
    const ids = ps(catalog, { ...DA, interests: ["ciencia"], formats: ["news"], lang: "both", volume: "full" }).ids;
    expect(ids.filter((x) => x.startsWith("en")).length).toBeLessThan(ids.filter((x) => x.startsWith("pt")).length);
  });
});
