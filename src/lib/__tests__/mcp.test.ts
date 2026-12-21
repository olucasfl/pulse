import { describe, expect, it, vi } from "vitest";
import { handleRpc, type Backend } from "../mcp/protocol";
import { TOOLS, makeBackend } from "../mcp/tools";
import type { SupabaseClient } from "@supabase/supabase-js";
import { generateToken, hashToken } from "../tokens";

const backend = (call = vi.fn(async () => "oi")): Backend => ({ tools: TOOLS, call });
const rpc = (method: string, params?: Record<string, unknown>, id: number | undefined = 1) => ({ jsonrpc: "2.0", id, method, params });

describe("MCP", () => {
  it("initialize negocia versão conhecida e anuncia tools", async () => {
    const r = (await handleRpc(rpc("initialize", { protocolVersion: "2025-03-26" }), backend())) as { result: { protocolVersion: string; capabilities: object } };
    expect(r.result.protocolVersion).toBe("2025-03-26");
    expect(r.result.capabilities).toHaveProperty("tools");
  });

  it("initialize com versão desconhecida responde com a mais nova que suportamos", async () => {
    const r = (await handleRpc(rpc("initialize", { protocolVersion: "1999-01-01" }), backend())) as { result: { protocolVersion: string } };
    expect(r.result.protocolVersion).toBe("2025-06-18");
  });

  it("tools/list: toda ferramenta tem título e indica se escreve", async () => {
    const r = (await handleRpc(rpc("tools/list"), backend())) as { result: { tools: typeof TOOLS } };
    expect(r.result.tools.length).toBeGreaterThan(0);
    for (const t of r.result.tools) {
      expect(t.title).toBeTruthy();
      expect(typeof t.annotations.readOnlyHint).toBe("boolean");
      expect(typeof t.annotations.destructiveHint).toBe("boolean");
    }
    expect(r.result.tools.find((t) => t.name === "rate_item")!.annotations.readOnlyHint).toBe(false);
    expect(r.result.tools.find((t) => t.name === "get_briefing")!.annotations.readOnlyHint).toBe(true);
  });

  it("tools/call devolve texto; erro da ferramenta vira isError, não falha do protocolo", async () => {
    const good = (await handleRpc(rpc("tools/call", { name: "get_briefing", arguments: {} }), backend())) as { result: { content: { text: string }[]; isError: boolean } };
    expect(good.result).toMatchObject({ isError: false, content: [{ type: "text", text: "oi" }] });
    const bad = (await handleRpc(rpc("tools/call", { name: "get_briefing" }), backend(vi.fn(async () => { throw new Error("falhou"); })))) as { result: { isError: boolean } };
    expect(bad.result.isError).toBe(true);
  });

  it("ferramenta desconhecida e método desconhecido dão erro JSON-RPC", async () => {
    expect(await handleRpc(rpc("tools/call", { name: "nao_existe" }), backend())).toHaveProperty("error");
    expect(await handleRpc(rpc("foo/bar"), backend())).toHaveProperty("error.code", -32601);
  });

  it("notificações não têm resposta", async () => {
    expect(await handleRpc(rpc("notifications/initialized", undefined, undefined), backend())).toBeNull();
  });

  it("rejeita mensagem que não é JSON-RPC", async () => {
    expect(await handleRpc({ method: "ping" } as never, backend())).toHaveProperty("error.code", -32600);
  });
});

describe("tokens", () => {
  it("gera tokens únicos com prefixo e o hash é estável e não revela o token", () => {
    const a = generateToken(), b = generateToken();
    expect(a).not.toBe(b);
    expect(a.startsWith("pulse_")).toBe(true);
    expect(hashToken(a)).toBe(hashToken(a));
    expect(hashToken(a)).toHaveLength(64);
    expect(hashToken(a)).not.toContain(a.slice(6, 20));
  });

  it("token só de leitura não vê nem executa ferramentas que alteram dados", async () => {
    const b = makeBackend({} as SupabaseClient, "u1", "read");
    expect(b.tools.every((x) => x.annotations.readOnlyHint)).toBe(true);
    expect(b.tools.map((x) => x.name)).not.toContain("rate_item");
    await expect(b.call("rate_item", { id: "x", value: 1 })).rejects.toThrow(/só de leitura/);
    await expect(b.call("save_item", { id: "x", saved: true })).rejects.toThrow(/só de leitura/);
    await expect(b.call("queue_item", { id: "x", queued: true })).rejects.toThrow(/só de leitura/);
    expect(makeBackend({} as SupabaseClient, "u1", "write").tools.map((x) => x.name)).toContain("rate_item");
  });

  describe("queue_item", () => {
    // Banco de mentira só com o que a ferramenta toca em interactions.
    const fake = (row: { queued_at: string | null } | null, selectError = false) => {
      const log: { op: string; arg?: unknown }[] = [];
      const chain = (op: string) => ({ eq: () => chain(op), maybeSingle: async () => ({ data: row, error: selectError ? { message: "column does not exist" } : null }) });
      const db = {
        from: () => ({
          select: () => chain("select"),
          update: (arg: unknown) => { log.push({ op: "update", arg }); return { eq: () => ({ eq: async () => ({ error: null }) }) }; },
          upsert: async (arg: unknown) => { log.push({ op: "upsert", arg }); return { error: null }; },
        }),
      } as unknown as SupabaseClient;
      return { b: makeBackend(db, "u1", "write"), log };
    };

    it("anuncia a ferramenta como de escrita", () => {
      const t = TOOLS.find((x) => x.name === "queue_item")!;
      expect(t.annotations.readOnlyHint).toBe(false);
      expect(t.inputSchema.required).toEqual(["id", "queued"]);
    });

    it("põe na fila gravando queued_at", async () => {
      const { b, log } = fake(null);
      expect(await b.call("queue_item", { id: "i1", queued: true })).toMatch(/na fila/i);
      expect(log[0].op).toBe("upsert");
      expect((log[0].arg as { item_id: string; queued_at: string }).item_id).toBe("i1");
      expect((log[0].arg as { queued_at: string }).queued_at).toMatch(/^\d{4}-/);
    });

    it("quem já está na fila não muda de posição", async () => {
      const { b, log } = fake({ queued_at: "2026-01-01T00:00:00Z" });
      expect(await b.call("queue_item", { id: "i1", queued: true })).toMatch(/já estava/);
      expect(log).toHaveLength(0);
    });

    it("tira da fila zerando queued_at", async () => {
      const { b, log } = fake({ queued_at: "2026-01-01T00:00:00Z" });
      expect(await b.call("queue_item", { id: "i1", queued: false })).toMatch(/tirado/i);
      expect(log[0]).toEqual({ op: "update", arg: { queued_at: null } });
    });

    it("exige queued booleano e avisa se falta a migração 0011", async () => {
      await expect(fake(null).b.call("queue_item", { id: "i1", queued: "sim" })).rejects.toThrow(/true ou false/);
      await expect(fake(null, true).b.call("queue_item", { id: "i1", queued: true })).rejects.toThrow(/0011/);
    });
  });
});
