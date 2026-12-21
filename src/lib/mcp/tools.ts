import type { SupabaseClient } from "@supabase/supabase-js";
import { getBriefing, getLibrary, getRankedFeed } from "../data";
import type { FeedEntry } from "../types";
import type { Backend, ToolDef } from "./protocol";

const read = { readOnlyHint: true, destructiveHint: false } as const;
const write = { readOnlyHint: false, destructiveHint: false, idempotentHint: true } as const;
const idProp = { id: { type: "string", description: "ID do item (veja nos resultados das outras ferramentas)" } };

export const TOOLS: ToolDef[] = [
  { name: "get_briefing", title: "Briefing de hoje", description: "Itens escolhidos para o usuário hoje (notícias, vídeo e podcast).", inputSchema: { type: "object", properties: {} }, annotations: read },
  { name: "get_feed", title: "Feed", description: "Itens recentes das fontes do usuário, já ordenados pelo gosto dele.", inputSchema: { type: "object", properties: { type: { type: "string", enum: ["news", "video", "podcast", "community"] }, limit: { type: "number" } } }, annotations: read },
  { name: "search_library", title: "Buscar na biblioteca", description: "Busca por texto entre itens salvos, histórico e feed recente.", inputSchema: { type: "object", properties: { query: { type: "string" } }, required: ["query"] }, annotations: read },
  { name: "get_item", title: "Detalhes de um item", description: "Título, resumo, fonte e links de um item.", inputSchema: { type: "object", properties: idProp, required: ["id"] }, annotations: read },
  { name: "rate_item", title: "Avaliar item", description: "Registra gostei (1), não quero ver (-1) ou remove a avaliação (0). Isso muda o que o feed mostra.", inputSchema: { type: "object", properties: { ...idProp, value: { type: "number", enum: [-1, 0, 1] } }, required: ["id", "value"] }, annotations: write },
  { name: "save_item", title: "Salvar item", description: "Salva ou remove dos salvos.", inputSchema: { type: "object", properties: { ...idProp, saved: { type: "boolean" } }, required: ["id", "saved"] }, annotations: write },
];

const brief = (e: FeedEntry) => ({
  id: e.id, tipo: e.kind, titulo: e.title, fonte: e.sourceTitle, publicado: e.publishedAt,
  resumo: e.summary, link: e.url, salvo: e.saved, avaliacao: e.liked, progresso: e.progressPct,
});

export function makeBackend(db: SupabaseClient, userId: string, scope: "read" | "write" = "read"): Backend {
  const canWrite = scope === "write";
  const find = async (id: string) => {
    const [feed, lib] = await Promise.all([getRankedFeed(db, userId), getLibrary(db, userId)]);
    const all = [...feed, ...lib.saved, ...lib.history];
    return all.find((e) => e.id === id);
  };
  const upsert = (itemId: string, patch: Record<string, unknown>) =>
    db.from("interactions").upsert({ user_id: userId, item_id: itemId, updated_at: new Date().toISOString(), ...patch }, { onConflict: "user_id,item_id" });

  return {
    // Token só de leitura nem vê as ferramentas que alteram dados.
    tools: canWrite ? TOOLS : TOOLS.filter((x) => x.annotations.readOnlyHint),
    async call(name, args) {
      if (!canWrite && TOOLS.find((x) => x.name === name)?.annotations.readOnlyHint === false)
        throw new Error("Este acesso é só de leitura. Gere outro com permissão de escrita em Conta.");
      switch (name) {
        case "get_briefing":
          return JSON.stringify((await getBriefing(db, userId)).briefing.map(brief), null, 1);
        case "get_feed": {
          const limit = Math.min(30, Math.max(1, Number(args.limit ?? 10)));
          const feed = await getRankedFeed(db, userId);
          return JSON.stringify(feed.filter((e) => !args.type || e.kind === args.type).slice(0, limit).map(brief), null, 1);
        }
        case "search_library": {
          const q = String(args.query ?? "").toLowerCase().trim();
          if (!q) throw new Error("Informe o que buscar");
          const [feed, lib] = await Promise.all([getRankedFeed(db, userId), getLibrary(db, userId)]);
          const seen = new Set<string>();
          const hits = [...lib.saved, ...lib.history, ...feed].filter((e) => {
            if (seen.has(e.id)) return false;
            seen.add(e.id);
            return `${e.title} ${e.summary ?? ""} ${e.sourceTitle}`.toLowerCase().includes(q);
          });
          return JSON.stringify(hits.slice(0, 15).map(brief), null, 1);
        }
        case "get_item": {
          const e = await find(String(args.id));
          if (!e) throw new Error("Item não encontrado");
          return JSON.stringify({ ...brief(e), audio: e.mediaUrl, videoId: e.embedId }, null, 1);
        }
        case "rate_item": {
          const v = Number(args.value);
          if (![-1, 0, 1].includes(v)) throw new Error("value deve ser -1, 0 ou 1");
          const { error } = await upsert(String(args.id), { liked: v });
          if (error) throw new Error("Não foi possível registrar");
          return "Avaliação registrada.";
        }
        case "save_item": {
          const { error } = await upsert(String(args.id), { saved: Boolean(args.saved) });
          if (error) throw new Error("Não foi possível salvar");
          return args.saved ? "Item salvo." : "Item removido dos salvos.";
        }
        default:
          throw new Error("Ferramenta desconhecida");
      }
    },
  };
}
