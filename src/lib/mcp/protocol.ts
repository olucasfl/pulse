/** Servidor MCP mínimo (JSON-RPC 2.0 sobre HTTP, sem estado). */

export interface ToolDef {
  name: string;
  title: string;
  description: string;
  inputSchema: { type: "object"; properties: Record<string, unknown>; required?: string[] };
  annotations: { readOnlyHint: boolean; destructiveHint: boolean; idempotentHint?: boolean; openWorldHint?: boolean };
}

export interface Backend {
  tools: ToolDef[];
  call(name: string, args: Record<string, unknown>): Promise<string>;
}

type Id = string | number | null;
interface Rpc {
  jsonrpc?: string;
  id?: Id;
  method?: string;
  params?: Record<string, unknown>;
}

const SUPPORTED = ["2025-06-18", "2025-03-26", "2024-11-05"];

const ok = (id: Id, result: unknown) => ({ jsonrpc: "2.0" as const, id, result });
const fail = (id: Id, code: number, message: string) => ({ jsonrpc: "2.0" as const, id, error: { code, message } });

/** Retorna a resposta, ou null para notificações (sem resposta). */
export async function handleRpc(msg: Rpc, backend: Backend): Promise<unknown | null> {
  const id = msg.id ?? null;
  const isNotification = msg.id === undefined;
  if (msg.jsonrpc !== "2.0" || typeof msg.method !== "string") return fail(id, -32600, "Requisição inválida");

  switch (msg.method) {
    case "initialize": {
      const asked = String(msg.params?.protocolVersion ?? "");
      return ok(id, {
        protocolVersion: SUPPORTED.includes(asked) ? asked : SUPPORTED[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: "pulse", title: "Pulse", version: "0.1.0" },
        instructions: "Acessa o briefing, a biblioteca e as avaliações do usuário no Pulse.",
      });
    }
    case "ping":
      return ok(id, {});
    case "tools/list":
      return ok(id, { tools: backend.tools });
    case "tools/call": {
      const name = String(msg.params?.name ?? "");
      if (!backend.tools.some((t) => t.name === name)) return fail(id, -32602, `Ferramenta desconhecida: ${name}`);
      try {
        const text = await backend.call(name, (msg.params?.arguments as Record<string, unknown>) ?? {});
        return ok(id, { content: [{ type: "text", text }], isError: false });
      } catch (e) {
        return ok(id, { content: [{ type: "text", text: e instanceof Error ? e.message : "Erro" }], isError: true });
      }
    }
    default:
      if (isNotification || msg.method.startsWith("notifications/")) return null;
      return fail(id, -32601, `Método não suportado: ${msg.method}`);
  }
}
