import { describe, expect, it } from "vitest";
import { BASE_WEIGHTS, buildProfile, engagement, interestEffect, interestReason, learnWeights, parseLearned, stepWeights, suggestSources, tokenize, weightsForToday, type CatalogSource, type Signal } from "../interest";
import { assemble, diversify, rank, type Candidate, type RankContext } from "../rank";
import { whyLabel } from "../data";
import { TOOLS } from "../mcp/tools";

const NOW = new Date("2026-12-21T12:00:00Z");
const daysAgo = (d: number) => new Date(NOW.getTime() - d * 86_400_000).toISOString();
const sig = (o: Partial<Signal> & { title: string }): Signal => ({
  itemId: o.title, sourceId: "ariel", sourceTitle: "Ariel Lazari", category: "Fé", kind: "video", summary: null, at: daysAgo(1),
  opened: true, progressPct: 80, liked: 0, saved: false, ...o,
});

describe("tokenize", () => {
  it("tira acento, número e palavras comuns, e junta pares", () => {
    const t = tokenize("Por que católicos fazem imagens? 2026 — A Bíblia proíbe");
    expect(t.words).toContain("catolicos");
    expect(t.words).toContain("biblia");
    expect(t.words).not.toContain("2026");
    expect(t.words).not.toContain("que");
    expect(t.bigrams).toContain("catolicos fazem");
  });
});

describe("engagement", () => {
  it("assistir pesa mais que só abrir, e rejeitar é negativo", () => {
    const base = { opened: false, progressPct: 0, liked: 0 as const, saved: false, kind: "video" as const };
    expect(engagement({ ...base, opened: true })).toBeGreaterThan(0);
    expect(engagement({ ...base, opened: true, progressPct: 60 })).toBeGreaterThan(engagement({ ...base, opened: true }));
    expect(engagement({ ...base, liked: -1 })).toBeLessThan(0);
    expect(engagement(base)).toBe(0);
  });
});

describe("buildProfile", () => {
  const signals = [
    sig({ title: "Por que católicos fazem imagens na igreja", summary: "A Bíblia proíbe imagens?" }),
    sig({ title: "Jesus nasceu mesmo no Natal", at: daysAgo(3) }),
    sig({ title: "Receita de bolo de cenoura", sourceId: "bolo", sourceTitle: "Cozinha", category: "Culinária", liked: -1, progressPct: 0, opened: false }),
  ];
  const p = buildProfile(signals, NOW);
  it("aprende termos positivos e negativos, e a origem de cada um", () => {
    expect(p.terms.get("catolicos")).toBeGreaterThan(0);
    expect(p.terms.get("cenoura")).toBeLessThan(0);
    expect(p.termFrom.get("catolicos")).toBe("Ariel Lazari");
    expect(p.categories.get("Fé")).toBeGreaterThan(0);
    expect(p.categories.get("Culinária")).toBeLessThan(0);
    expect(p.signals).toBe(3);
  });
  it("sinal antigo vale menos que o recente", () => {
    const novo = buildProfile([sig({ title: "Liturgia católica", at: daysAgo(1) })], NOW).terms.get("liturgia")!;
    const velho = buildProfile([sig({ title: "Liturgia católica", at: daysAgo(55) })], NOW).terms.get("liturgia")!;
    expect(novo).toBeGreaterThan(velho * 2);
  });
  it("sem histórico o perfil é vazio e não muda nada", () => {
    const e = buildProfile([], NOW);
    expect(e.signals).toBe(0);
    expect(interestEffect({ text: "católicos" }, e)).toBe(0);
    expect(interestEffect({ text: "católicos" }, undefined)).toBe(0);
  });
});

describe("interestEffect e motivo", () => {
  const p = buildProfile([sig({ title: "Por que católicos fazem imagens na igreja", summary: "A Bíblia proíbe imagens?" }), sig({ title: "Missa e liturgia católica no Natal" })], NOW);
  it("itens parecidos sobem, de outro assunto ficam neutros, limitados a +0.5", () => {
    const igual = interestEffect({ text: "Católicos e a liturgia da missa de Natal", category: "Fé" }, p);
    const outro = interestEffect({ text: "Placa de vídeo nova da Nvidia", category: "Tecnologia" }, p);
    expect(igual).toBeGreaterThan(0.2);
    expect(igual).toBeLessThanOrEqual(0.5);
    expect(outro).toBeLessThanOrEqual(0.05);
  });
  it("explica pela fonte que gerou o interesse, mas não para a própria fonte", () => {
    expect(interestReason({ text: "Católicos e a liturgia da missa de Natal", sourceTitle: "Padre Paulo" }, p)).toBe("Porque você assiste Ariel Lazari");
    expect(interestReason({ text: "Católicos e a liturgia da missa de Natal", sourceTitle: "Ariel Lazari" }, p)).toBeNull();
    expect(interestReason({ text: "Placa de vídeo da Nvidia", sourceTitle: "X" }, p)).toBeNull();
  });
});

describe("ranking: só sobe e desce, nada some", () => {
  const p = buildProfile([sig({ title: "Católicos e a liturgia da missa" }), sig({ title: "Bolo de cenoura", sourceId: "b", sourceTitle: "Cozinha", category: "Culinária", liked: -1, opened: false, progressPct: 0 })], NOW);
  const ctx = { now: NOW, states: new Map(), sourceAffinity: new Map(), daySeed: "x", interest: p };
  const cand = (id: string, text: string, kind: Candidate["kind"] = "news", category: string | null = null): Candidate => ({ id, sourceId: "s" + id, kind, publishedAt: NOW.toISOString(), text, title: text, category });
  it("o parecido com o que assisto fica na frente de um neutro, e a lista tem os mesmos itens", () => {
    const items = [cand("a", "Clima da semana"), cand("b", "Católicos e a liturgia da missa", "podcast", "Fé"), cand("c", "Bolo de cenoura de domingo", "video", "Culinária")];
    const out = rank(items, ctx).map((i) => i.id);
    expect(out.sort()).toEqual(["a", "b", "c"]);
    const ordered = rank(items, ctx).map((i) => i.id);
    expect(ordered[0]).toBe("b");
    expect(ordered[2]).toBe("c");
  });
  it("vale para todos os tipos, inclusive conversas, sem esconder", () => {
    const out = rank([cand("x", "Católicos e a liturgia", "community", "Fé"), cand("y", "Bolo de cenoura", "community", "Culinária")], ctx);
    expect(out).toHaveLength(2);
    expect(out[0].id).toBe("x");
  });
});

describe("suggestSources", () => {
  const p = buildProfile([sig({ title: "Por que católicos fazem imagens", summary: "Bíblia" }), sig({ title: "Missa no Natal" })], NOW);
  const cat = (o: Partial<CatalogSource> & { id: string; title: string }): CatalogSource => ({ kind: "video", category: null, lang: "pt", subscribed: false, ...o });
  const catalog = [
    cat({ id: "1", title: "Padre Paulo Ricardo", category: "Fé" }),
    cat({ id: "2", title: "Católicos Podcast", kind: "podcast", category: "Fé" }),
    cat({ id: "3", title: "Vatican News (EN)", kind: "news", category: "Fé", lang: "en" }),
    cat({ id: "4", title: "Receitas", category: "Culinária" }),
    cat({ id: "5", title: "Ariel Lazari", category: "Fé", subscribed: true }),
    cat({ id: "6", title: "Em alta no Google", kind: "community", category: "Em alta" }),
    cat({ id: "7", title: "Sem categoria" }),
  ];
  it("sugere só o que combina, ainda não ligado, com o motivo, e português primeiro", () => {
    const out = suggestSources(p, catalog);
    const ids = out.map((s) => s.source.id);
    expect(ids).toContain("1");
    expect(ids).toContain("2");
    expect(ids).not.toContain("4");
    expect(ids).not.toContain("5");
    expect(ids).not.toContain("6");
    expect(ids).not.toContain("7");
    expect(out.find((s) => s.source.id === "1")!.reason).toBe("Porque você assiste Ariel Lazari");
    expect(ids.indexOf("1")).toBeLessThan(ids.indexOf("3") === -1 ? 99 : ids.indexOf("3"));
  });
  it("fonte dispensada (\"Não quero essa\") nunca volta, e as outras seguem sendo sugeridas", () => {
    const base = suggestSources(p, catalog).map((s) => s.source.id);
    expect(base).toContain("1");
    const out = suggestSources(p, catalog, { dismissed: new Set(["1"]) }).map((s) => s.source.id);
    expect(out).not.toContain("1");
    expect(out).toContain("2");
    // Sem nada dispensado (ou sem a tabela), nada muda.
    expect(suggestSources(p, catalog, { dismissed: new Set() }).map((s) => s.source.id)).toEqual(base);
  });
  it("dispensar libera a vaga para a próxima sugestão", () => {
    const one = suggestSources(p, catalog, { limit: 1 })[0].source.id;
    const next = suggestSources(p, catalog, { limit: 1, dismissed: new Set([one]) })[0]?.source.id;
    expect(next).toBeDefined();
    expect(next).not.toBe(one);
  });
  it("sem histórico não sugere nada; fonte rejeitada não volta", () => {
    expect(suggestSources(buildProfile([], NOW), catalog)).toEqual([]);
    const rej = buildProfile([sig({ title: "Católicos", sourceId: "1", sourceTitle: "Padre Paulo Ricardo", liked: -1, opened: false, progressPct: 0 })], NOW);
    expect(suggestSources(rej, catalog).map((s) => s.source.id)).not.toContain("1");
  });
  it("intercala os tipos", () => {
    const kinds = suggestSources(p, catalog, { limit: 2 }).map((s) => s.source.kind);
    expect(new Set(kinds).size).toBe(2);
  });
});

describe("MCP suggest_sources", () => {
  it("é só de leitura", () => {
    expect(TOOLS.find((t) => t.name === "suggest_sources")?.annotations.readOnlyHint).toBe(true);
  });
});

describe("pesos aprendidos", () => {
  const many = (n: number, o: Partial<Signal> = {}) => Array.from({ length: n }, (_, i) => sig({ title: "Item " + i, itemId: "i" + i, sourceId: "src" + (i % 4), ...o }));
  it("com pouco histórico, fica no padrão", () => {
    expect(learnWeights(many(3)).target).toEqual(BASE_WEIGHTS);
    expect(learnWeights([]).confidence).toBe(0);
  });
  it("quem abre o que acabou de sair valoriza mais a recência; quem abre coisa antiga, menos", () => {
    const fresh = learnWeights(many(40, { at: daysAgo(1), publishedAt: new Date(NOW.getTime() - 2 * 3_600_000 - 86_400_000).toISOString() })).target;
    const old = learnWeights(many(40, { at: daysAgo(1), publishedAt: daysAgo(30) })).target;
    expect(fresh.recency).toBeGreaterThan(1);
    expect(old.recency).toBeLessThan(1);
  });
  it("quem sempre volta nas mesmas fontes sobe a afinidade de fonte", () => {
    const loyal = learnWeights(many(40, { publishedAt: daysAgo(2) })).target; // 4 fontes, 10 itens cada
    const spread = learnWeights(Array.from({ length: 40 }, (_, i) => sig({ title: "t" + i, itemId: "i" + i, sourceId: "s" + i, publishedAt: daysAgo(2) }))).target;
    expect(loyal.affinity).toBeGreaterThan(0.45);
    expect(spread.affinity).toBeLessThan(0.45);
  });
  it("quem assiste coisa longa ganha viés para duração; quem assiste curto, o oposto", () => {
    const long = learnWeights(many(40, { durationSec: 3600 })).target;
    const short = learnWeights(many(40, { durationSec: 90 })).target;
    expect(long.longBias).toBeGreaterThan(0.05);
    expect(short.longBias).toBeLessThan(-0.05);
    expect(long.longBias).toBeLessThanOrEqual(0.15);
  });
  it("muda devagar: um passo por dia anda só uma fração", () => {
    const target = { recency: 1.4, affinity: 0.7, interest: 1.3, longBias: 0.15 };
    const d1 = stepWeights(BASE_WEIGHTS, target);
    expect(d1.recency).toBeCloseTo(1.1, 5);
    expect(d1.recency).toBeLessThan(target.recency);
    const hoje = weightsForToday(null, target, "2026-12-21");
    expect(hoje.changed).toBe(true);
    expect(weightsForToday(hoje, target, "2026-12-21").changed).toBe(false);
    expect(weightsForToday(hoje, target, "2026-12-22").weights.recency).toBeGreaterThan(hoje.weights.recency);
  });
  it("estado salvo estranho volta ao padrão sem quebrar", () => {
    expect(parseLearned(null)).toBeNull();
    expect(parseLearned("x")).toBeNull();
    expect(parseLearned({ day: "2026-12-21", weights: { recency: "abc", affinity: 99 } })?.weights).toEqual({ recency: 1, affinity: 0.9, interest: 1, longBias: 0 });
  });
});

describe("mistura final: exploração e diversificação", () => {
  const ctx = (interest = buildProfile([sig({ title: "Católicos e a liturgia da missa" })], NOW)): RankContext => ({ now: NOW, states: new Map(), sourceAffinity: new Map(), daySeed: "2026-12-21", interest, mix: true });
  const cand = (id: string, source: string, text: string, kind: Candidate["kind"] = "news"): Candidate => ({ id, sourceId: source, kind, publishedAt: NOW.toISOString(), text, title: text });
  const list = (): Candidate[] => [
    ...Array.from({ length: 20 }, (_, i) => cand("p" + i, "s" + (i % 7), "Católicos e a liturgia da missa " + i)),
    ...Array.from({ length: 12 }, (_, i) => cand("o" + i, "x" + i, "Clima e tempo na semana " + i)),
  ];
  it("coloca cerca de 15% de itens fora do perfil no topo, sempre os mesmos no mesmo dia, sem tirar nada", () => {
    const a = assemble(list(), ctx());
    const b = assemble(list(), ctx());
    expect(a.items.map((i) => i.id)).toEqual(b.items.map((i) => i.id));
    expect(a.items).toHaveLength(32);
    expect(new Set(a.items.map((i) => i.id)).size).toBe(32);
    expect(a.explored.size).toBe(3);
    for (const id of a.explored) expect(id.startsWith("o")).toBe(true);
    const top = a.items.slice(0, 20).filter((i) => i.id.startsWith("o")).length;
    expect(top).toBe(3);
    const outro = assemble(list(), { ...ctx(), daySeed: "2026-12-22" });
    expect([...outro.explored].sort()).not.toEqual([...a.explored].sort());
  });
  it("sem histórico não explora nem reordena", () => {
    const l = list();
    expect(assemble(l, ctx(buildProfile([], NOW))).items.map((i) => i.id)).toEqual(l.map((i) => i.id));
  });
  it("conversa nunca é escolhida como exploração", () => {
    const l = [...list().slice(0, 20), ...Array.from({ length: 6 }, (_, i) => cand("c" + i, "c" + i, "Clima tempo " + i, "community"))];
    for (const id of assemble(l, ctx()).explored) expect(id.startsWith("c")).toBe(false);
  });
  it("no máximo 2 seguidos da mesma fonte e mistura de tipos nos 6 primeiros, sem perder item", () => {
    const l: Candidate[] = [
      ...Array.from({ length: 6 }, (_, i) => cand("a" + i, "A", "t", "video")),
      ...Array.from({ length: 4 }, (_, i) => cand("b" + i, "B" + i, "t", "podcast")),
      ...Array.from({ length: 4 }, (_, i) => cand("n" + i, "N" + i, "t", "news")),
    ];
    const out = diversify(l);
    expect(out).toHaveLength(l.length);
    expect(new Set(out.map((i) => i.id)).size).toBe(l.length);
    let run = 1;
    for (let i = 1; i < out.length; i++) {
      run = out[i].sourceId === out[i - 1].sourceId ? run + 1 : 1;
      expect(run).toBeLessThanOrEqual(2);
    }
    const kinds = out.slice(0, 6).map((i) => i.kind);
    for (const k of ["video", "podcast", "news"]) expect(kinds.filter((x) => x === k).length).toBeLessThanOrEqual(3);
    expect(new Set(kinds).size).toBeGreaterThanOrEqual(2);
  });
  it("só uma fonte na lista: mantém tudo (a regra não pode esconder)", () => {
    const l = Array.from({ length: 5 }, (_, i) => cand("z" + i, "Z", "t"));
    expect(diversify(l).map((i) => i.id)).toEqual(l.map((i) => i.id));
  });
  it("viés de duração sobe vídeo longo para quem assiste longo", () => {
    const base = { now: NOW, states: new Map(), sourceAffinity: new Map(), daySeed: "x", weights: { ...BASE_WEIGHTS, longBias: 0.15 } } as RankContext;
    const a = { ...cand("curto", "s1", "x", "video"), durationSec: 90 };
    const b = { ...cand("longo", "s2", "x", "video"), durationSec: 3600 };
    expect(rank([a, b], base).map((i) => i.id)).toEqual(["longo", "curto"]);
  });
});

describe("motivo da recomendação", () => {
  const p = buildProfile([sig({ title: "Católicos e a liturgia da missa" })], NOW);
  it("explora, parecido, canal, assunto e área, nessa ordem de prioridade", () => {
    const c = { id: "1", text: "Católicos e a liturgia da missa", sourceId: "outro", sourceTitle: "Padre Paulo", category: "Fé" };
    expect(whyLabel(c, p, [], new Set(["1"]))).toBe("Para você descobrir");
    expect(whyLabel(c, p, [], new Set())).toBe("Porque você assiste Ariel Lazari");
    expect(whyLabel({ ...c, text: "Outro texto", sourceId: "ariel" }, p, [], new Set())).toBe("Do canal que você acompanha");
    expect(whyLabel({ ...c, text: "Placa de vídeo nova", category: null }, p, [{ topic: "placa de video", weight: 2 }], new Set())).toBe("Assunto que você marcou: placa de video");
    expect(whyLabel({ ...c, text: "Outro texto qualquer", sourceId: "z" }, p, [], new Set())).toBe("Da área que você acompanha: Fé");
    expect(whyLabel({ ...c, text: "Outro texto qualquer", sourceId: "z", category: "Esportes" }, p, [], new Set())).toBeNull();
  });
});
