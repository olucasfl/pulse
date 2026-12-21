import { describe, expect, it } from "vitest";
import { buildProfile, engagement, interestEffect, interestReason, suggestSources, tokenize, type CatalogSource, type Signal } from "../interest";
import { rank, type Candidate } from "../rank";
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
