import type { SupabaseClient } from "@supabase/supabase-js";
import { getBriefing, getLibrary, getRankedFeed, getSources, type SourceEntry } from "../data";
import { deleteTopic, loadTopics, normalize, saveTopic, WEIGHT_LABEL } from "../topics";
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
  { name: "list_preferences", title: "Ver preferências", description: "Assuntos que o usuário pediu para ver mais ou menos (peso 2 muito mais, 1 mais, -1 menos, -2 nunca mostrar) e quantas fontes estão ativas.", inputSchema: { type: "object", properties: {} }, annotations: read },
  { name: "list_sources", title: "Listar fontes", description: "Fontes do catálogo e as do usuário, com id e se estão ativas. Use query para buscar por nome, categoria ou tipo.", inputSchema: { type: "object", properties: { query: { type: "string" }, only_active: { type: "boolean" }, limit: { type: "number" } } }, annotations: read },
  { name: "set_topic", title: "Preferência de assunto", description: "Dá mais ou menos peso a um assunto em texto livre (ex.: \"futebol\", \"inteligência artificial\"). Casa com título, resumo e fonte. weight: 2 muito mais, 1 mais, -1 menos, -2 nunca mostrar. Vale para o feed e o briefing.", inputSchema: { type: "object", properties: { topic: { type: "string", description: "Assunto, de 2 a 60 caracteres" }, weight: { type: "number", enum: [-2, -1, 1, 2] } }, required: ["topic", "weight"] }, annotations: write },
  { name: "remove_topic", title: "Remover preferência de assunto", description: "Volta um assunto ao normal, sem peso extra.", inputSchema: { type: "object", properties: { topic: { type: "string" } }, required: ["topic"] }, annotations: write },
  { name: "set_source", title: "Ligar ou desligar fonte", description: "Liga ou desliga uma fonte já existente (use list_sources para achar). Aceita o id ou o nome. Não cria fontes novas.", inputSchema: { type: "object", properties: { source: { type: "string", description: "ID ou nome da fonte" }, enabled: { type: "boolean" } }, required: ["source", "enabled"] }, annotations: write },
];

const sourceBrief = (s: SourceEntry) => ({ id: s.id, nome: s.title, tipo: s.kind, categoria: s.category, idioma: s.lang, ativa: s.subscribed });

function pickSource(all: SourceEntry[], ref: string): SourceEntry {
  const byId = all.find((s) => s.id === ref);
  if (byId) return byId;
  const n = normalize(ref);
  if (!n) throw new Error("Informe o nome ou o id da fonte.");
  const exact = all.filter((s) => normalize(s.title) === n);
  if (exact.length === 1) return exact[0];
  const part = all.filter((s) => normalize(s.title).includes(n));
  if (part.length === 1) return part[0];
  if (part.length === 0) throw new Error("Nenhuma fonte com esse nome. Use list_sources para buscar.");
  throw new Error(`Várias fontes combinam, use o id: ${part.slice(0, 8).map((s) => `${s.title} (${s.id})`).join("; ")}`);
}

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
        case "list_preferences": {
          const [topics, sources] = await Promise.all([loadTopics(db, userId), getSources(db, userId)]);
          return JSON.stringify({ assuntos: topics.map((t) => ({ assunto: t.topic, peso: t.weight, significa: WEIGHT_LABEL[t.weight] })), fontesAtivas: sources.filter((s) => s.subscribed).length, fontesNoCatalogo: sources.length }, null, 1);
        }
        case "list_sources": {
          const q = normalize(String(args.query ?? ""));
          const limit = Math.min(50, Math.max(1, Number(args.limit ?? 20)));
          const all = await getSources(db, userId);
          const hits = all
            .filter((s) => !args.only_active || s.subscribed)
            .filter((s) => !q || normalize(`${s.title} ${s.category ?? ""} ${s.kind}`).includes(q));
          return JSON.stringify({ total: hits.length, fontes: hits.slice(0, limit).map(sourceBrief) }, null, 1);
        }
        case "set_topic": {
          const t = await saveTopic(db, userId, args.topic, args.weight);
          return `Assunto "${t.topic}": ${WEIGHT_LABEL[t.weight]}.`;
        }
        case "remove_topic": {
          await deleteTopic(db, userId, args.topic);
          return "Assunto removido.";
        }
        case "set_source": {
          const s = pickSource(await getSources(db, userId), String(args.source ?? ""));
          const on = Boolean(args.enabled);
          const { error } = on
            ? await db.from("user_sources").upsert({ user_id: userId, source_id: s.id }, { onConflict: "user_id,source_id" })
            : await db.from("user_sources").delete().eq("user_id", userId).eq("source_id", s.id);
          if (error) throw new Error("Não foi possível alterar a fonte.");
          return `${s.title}: ${on ? "ligada" : "desligada"}.`;
        }
        default:
          throw new Error("Ferramenta desconhecida");
      }
    },
  };
}
