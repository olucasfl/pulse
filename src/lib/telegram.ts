import type { SupabaseClient } from "@supabase/supabase-js";
import { getBriefing } from "./data";
import type { FeedEntry } from "./types";

const API = process.env.TELEGRAM_API_BASE ?? "https://api.telegram.org";

export const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const LABEL = { news: "Notícia", video: "Vídeo", podcast: "Podcast", community: "Comunidade" } as const;

export function formatItem(e: FeedEntry): string {
  const lines = [`<i>${LABEL[e.kind]}</i>`, `<b>${escapeHtml(e.title)}</b>`, escapeHtml(e.sourceTitle)];
  if (e.summary) lines.push("", escapeHtml(e.summary.length > 220 ? e.summary.slice(0, 219) + "…" : e.summary));
  lines.push("", `<a href="${escapeHtml(e.url)}">Abrir</a>`);
  return lines.join("\n");
}

export const itemKeyboard = (e: FeedEntry) => ({
  inline_keyboard: [[
    { text: "Gostei", callback_data: `like:${e.id}` },
    { text: "Menos disso", callback_data: `dislike:${e.id}` },
    { text: "Salvar", callback_data: `save:${e.id}` },
  ]],
});

export async function tg(method: string, body: Record<string, unknown>) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) throw new Error("TELEGRAM_BOT_TOKEN não configurado");
  const res = await fetch(`${API}/bot${token}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Telegram ${method}: HTTP ${res.status}`);
  return res.json();
}

export async function sendBriefing(db: SupabaseClient, userId: string, chatId: number) {
  const { briefing } = await getBriefing(db, userId);
  if (briefing.length === 0) {
    await tg("sendMessage", { chat_id: chatId, text: "Ainda não há itens para o seu briefing. Tente mais tarde." });
    return 0;
  }
  await tg("sendMessage", { chat_id: chatId, text: "<b>Seu briefing de hoje</b>", parse_mode: "HTML" });
  for (const e of briefing) {
    await tg("sendMessage", { chat_id: chatId, text: formatItem(e), parse_mode: "HTML", reply_markup: itemKeyboard(e), link_preview_options: { is_disabled: true } });
  }
  return briefing.length;
}

/** Envia o briefing a quem vinculou o Telegram e não pausou. Falha de um não derruba os outros. */
export async function sendDailyBriefings(db: SupabaseClient) {
  if (!process.env.TELEGRAM_BOT_TOKEN) return { skipped: true as const };
  const { data } = await db.from("telegram_links").select("user_id, chat_id").eq("daily", true).not("chat_id", "is", null);
  let sent = 0;
  const failed: string[] = [];
  for (const row of data ?? []) {
    try {
      await sendBriefing(db, row.user_id as string, Number(row.chat_id));
      sent++;
    } catch (e) {
      failed.push(e instanceof Error ? e.message : String(e));
    }
  }
  return { skipped: false as const, sent, failed };
}
