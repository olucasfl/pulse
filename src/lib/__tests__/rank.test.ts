import { describe, expect, it } from "vitest";
import { pickBriefing, rank, type Candidate, type ItemState, type RankContext } from "../rank";

const NOW = new Date("2026-12-20T12:00:00Z");
const hoursAgo = (h: number) => new Date(NOW.getTime() - h * 3_600_000).toISOString();
const c = (id: string, sourceId: string, h: number, kind: Candidate["kind"] = "news"): Candidate => ({ id, sourceId, kind, publishedAt: hoursAgo(h) });
const ctx = (states: [string, Partial<ItemState>][] = [], aff: [string, number][] = []): RankContext => ({
  now: NOW,
  states: new Map(states.map(([k, v]) => [k, { liked: 0, saved: false, progressPct: 0, ...v }])),
  sourceAffinity: new Map(aff),
  daySeed: "2026-12-20",
});

describe("rank", () => {
  it("itens rejeitados saem do ranking", () => {
    const out = rank([c("a", "s1", 1), c("b", "s1", 2)], ctx([["a", { liked: -1 }]]));
    expect(out.map((i) => i.id)).toEqual(["b"]);
  });

  it("mais novo ganha de mais velho quando o resto é igual", () => {
    const out = rank([c("old", "s1", 120), c("new", "s2", 1)], ctx());
    expect(out[0].id).toBe("new");
  });

  it("fonte curtida sobe", () => {
    const out = rank([c("x", "s1", 10), c("y", "s2", 10)], ctx([], [["s2", 3]]));
    expect(out[0].id).toBe("y");
  });

  it("item parcialmente consumido sobe e concluído desce (não conta como ignorado)", () => {
    const out = rank([c("done", "s1", 5), c("part", "s1", 5), c("fresh", "s1", 5)], ctx([["done", { progressPct: 100 }], ["part", { progressPct: 40 }]]));
    expect(out[0].id).toBe("part");
    expect(out[out.length - 1].id).toBe("done");
  });

  it("é determinístico no mesmo dia", () => {
    const items = [c("a", "s", 3), c("b", "s", 3), c("d", "s", 3)];
    expect(rank(items, ctx()).map((i) => i.id)).toEqual(rank(items, ctx()).map((i) => i.id));
  });
});

describe("pickBriefing", () => {
  it("monta 3 notícias, 1 vídeo e 1 podcast quando há de tudo", () => {
    const items = [c("n1", "s", 1), c("n2", "s", 1), c("n3", "s", 1), c("n4", "s", 1), c("v1", "s", 1, "video"), c("v2", "s", 1, "video"), c("p1", "s", 1, "podcast")];
    const out = pickBriefing(items);
    expect(out.map((i) => i.kind).sort()).toEqual(["news", "news", "news", "podcast", "video"]);
  });
  it("funciona com poucos tipos", () => {
    expect(pickBriefing([c("n1", "s", 1)])).toHaveLength(1);
  });
});

import { storyCoverage, rank as rankAll } from "../rank";
describe("relevância das notícias", () => {
  const base = { kind: "news" as const, publishedAt: new Date().toISOString() };
  it("história coberta por várias fontes sobe; opinião e shorts descem", () => {
    const items = [
      { ...base, id: "a", sourceId: "s1", title: "Nvidia sobe na bolsa após resultado recorde com chips de IA" },
      { ...base, id: "b", sourceId: "s2", title: "Ação da Nvidia dispara na bolsa depois de resultado recorde em chips de IA" },
      { ...base, id: "c", sourceId: "s3", title: "Opinião - o que penso sobre um assunto qualquer da semana" },
      { ...base, id: "d", sourceId: "s4", title: "Cachorro aprende a surfar em praia da Austrália", publishedAt: base.publishedAt },
    ];
    const cov = storyCoverage(items);
    expect(cov.get("a")).toBe(2);
    expect(cov.get("d")).toBe(1);
    const ctx = { now: new Date(), states: new Map(), sourceAffinity: new Map(), daySeed: "x", coverage: cov };
    const order = rankAll(items, ctx).map((i) => i.id);
    expect(order.indexOf("a")).toBeLessThan(order.indexOf("c"));
    expect(order.indexOf("a")).toBeLessThan(order.indexOf("d"));
  });
});

describe("Comunidade mostra tudo", () => {
  const now = new Date();
  const mk = (id: string, kind: "news" | "community"): Candidate => ({ id, sourceId: "s" + id, kind, publishedAt: now.toISOString(), title: "t", text: "assunto proibido " + id });
  const c = { now, states: new Map(), sourceAffinity: new Map(), daySeed: "x", topics: [{ topic: "assunto proibido", weight: -2 as const }] };
  it("assunto -2 esconde notícia, mas só rebaixa conversa", () => {
    const out = rank([mk("n", "news"), mk("c", "community")], c).map((i) => i.id);
    expect(out).toEqual(["c"]);
  });
  it("a conversa rebaixada fica atrás de uma sem o assunto", () => {
    const ok: Candidate = { ...mk("ok", "community"), text: "outra coisa" };
    expect(rank([mk("c", "community"), ok], c).map((i) => i.id)).toEqual(["ok", "c"]);
  });
});
