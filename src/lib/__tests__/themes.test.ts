import { describe, expect, it } from "vitest";
import { buildThemes, matchesQuery, matchesTheme, passesThemes, searchText, themeCounts, type Theme } from "../themes";

const themes = buildThemes({ answers: null, topics: [{ topic: "corinthians", weight: 2 }, { topic: "typescript", weight: 1 }, { topic: "política", weight: -1 }], sourceCategories: ["Fé", "Culinária"] });
const t = (k: string) => themes.find((x) => x.key === k) as Theme;

describe("matchesTheme", () => {
  it("religião pega vídeo de canal de fé pela categoria e podcast pelo texto", () => {
    expect(matchesTheme({ title: "Reflexão de hoje", sourceTitle: "Canal X", sourceCategory: "Fé" }, t("religiao"))).toBe(true);
    expect(matchesTheme({ title: "Episódio sobre a Bíblia e a missa", sourceTitle: "Podcast Y", sourceCategory: "Cultura" }, t("religiao"))).toBe(true);
  });
  it("Corinthians pega notícia pelo texto, sem acento e por palavra inteira", () => {
    expect(matchesTheme({ title: "Timão vence na Neo Química", sourceTitle: "Portal", sourceCategory: "Esportes" }, t("corinthians"))).toBe(true);
    expect(matchesTheme({ title: "CORINTHIANS anuncia reforço", sourceTitle: "Portal" }, t("corinthians"))).toBe(true);
  });
  it("item sem relação fica de fora e ia não casa com polícia", () => {
    expect(matchesTheme({ title: "Polícia prende suspeito", sourceTitle: "G1", sourceCategory: "Brasil" }, t("ia"))).toBe(false);
    expect(matchesTheme({ title: "Receita de bolo", sourceTitle: "Cozinha", sourceCategory: "Culinária" }, t("religiao"))).toBe(false);
  });
});

describe("buildThemes", () => {
  it("assuntos com peso positivo viram tema e vêm primeiro; negativos não aparecem", () => {
    expect(themes[0].key).toBe("corinthians");
    expect(themes.some((x) => x.key === "typescript")).toBe(true);
    expect(themes.some((x) => x.key === "politica")).toBe(false);
  });
  it("categoria de fonte sem tema próprio vira tema; a que já é coberta não duplica", () => {
    expect(themes.some((x) => x.label === "Culinária")).toBe(true);
    expect(themes.filter((x) => x.categories.includes("Fé")).length).toBe(1);
  });
});

describe("themeCounts / passesThemes", () => {
  const items = [
    { id: "1", title: "Missa de domingo", sourceTitle: "Igreja", sourceCategory: "Fé" },
    { id: "2", title: "Corinthians 2 x 0", sourceTitle: "Esporte", sourceCategory: "Esportes" },
    { id: "3", title: "Clima amanhã", sourceTitle: "Tempo", sourceCategory: "Brasil" },
  ];
  const { counts, byItem } = themeCounts(items, themes);
  it("conta por tema", () => { expect(counts.get("religiao")).toBe(1); expect(counts.get("corinthians")).toBe(1); expect(counts.get("ia")).toBeUndefined(); });
  it("seleção é união e vazio deixa tudo passar", () => {
    expect(items.filter((i) => passesThemes(byItem.get(i.id), ["religiao", "corinthians"])).map((i) => i.id)).toEqual(["1", "2"]);
    expect(items.filter((i) => passesThemes(byItem.get(i.id), [])).length).toBe(3);
  });
});

describe("busca livre", () => {
  const txt = searchText({ title: "Claude Opus 5.5 estreia", summary: "Anthropic lança modelo", sourceTitle: "Estadão" });
  it("acha por parte da palavra, sem acento e sem diferenciar maiúsculas", () => {
    expect(matchesQuery(txt, "claude")).toBe(true);
    expect(matchesQuery(txt, "CLAUD")).toBe(true);
    expect(matchesQuery(txt, "estadao")).toBe(true);
  });
  it("todas as palavras precisam aparecer", () => {
    expect(matchesQuery(txt, "claude anthropic")).toBe(true);
    expect(matchesQuery(txt, "claude futebol")).toBe(false);
  });
  it("busca vazia passa tudo", () => expect(matchesQuery(txt, "  ")).toBe(true));
});

describe("grupos de tema", () => {
  it("assunto da pessoa vai para Seus assuntos; categoria sem tema vira Categorias das fontes", () => {
    expect(t("corinthians").group).toBe("assuntos");
    expect(themes.find((x) => x.label === "Culinária")?.group).toBe("categorias");
    expect(t("religiao").group).toBe("interesses");
  });
});
