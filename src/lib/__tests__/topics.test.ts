import { describe, expect, it } from "vitest";
import { matchesTopic, normalize, parseTopic, parseWeight, topicEffect } from "../topics";
import { rank, type RankContext } from "../rank";

const NOW = new Date("2026-12-20T12:00:00Z");
const ctx = (topics: RankContext["topics"]): RankContext => ({ now: NOW, states: new Map(), sourceAffinity: new Map(), daySeed: "x", topics });
const item = (id: string, text: string) => ({ id, sourceId: "s", kind: "news" as const, publishedAt: NOW.toISOString(), text });

describe("assuntos", () => {
  it("normaliza acento, caixa e espaços", () => {
    expect(normalize("  Fórmula   1 ")).toBe("formula 1");
    expect(parseTopic("Inteligência Artificial")).toBe("inteligencia artificial");
  });
  it("valida tamanho e peso", () => {
    expect(() => parseTopic("a")).toThrow();
    expect(() => parseTopic("x".repeat(61))).toThrow();
    expect(() => parseWeight(3)).toThrow();
    expect(() => parseWeight(0)).toThrow();
    expect(parseWeight("-2")).toBe(-2);
  });
  it("casa palavra inteira: ia não casa com polícia", () => {
    expect(matchesTopic(normalize("A polícia prendeu"), "ia")).toBe(false);
    expect(matchesTopic(normalize("Nova IA da OpenAI"), "ia")).toBe(true);
    expect(matchesTopic(normalize("C++ e Rust"), "c++")).toBe(true);
  });
  it("mais sobe, menos desce, nunca mostrar remove", () => {
    const items = [item("a", "Resultado do futebol"), item("b", "Política hoje"), item("c", "Fofoca de famosos")];
    const out = rank(items, ctx([{ topic: "futebol", weight: 2 }, { topic: "fofoca", weight: -2 }, { topic: "politica", weight: -1 }])).map((i) => i.id);
    expect(out).toEqual(["a", "b"]);
  });
  it("o efeito acumulado é limitado", () => {
    const topics = [1, 2, 3, 4, 5].map((n) => ({ topic: `t${n}`, weight: 2 as const }));
    expect(topicEffect("t1 t2 t3 t4 t5", topics).delta).toBe(0.9);
  });
});
