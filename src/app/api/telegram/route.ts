import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendBriefing, tg } from "@/lib/telegram";

interface Update {
  message?: { chat: { id: number }; text?: string };
  callback_query?: { id: string; data?: string; message?: { chat: { id: number } } };
}

const HELP = "Comandos:\n/briefing — receber o briefing agora\n/parar — pausar o envio diário\n/retomar — voltar a receber todo dia";

export async function POST(request: NextRequest) {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (!secret || request.headers.get("x-telegram-bot-api-secret-token") !== secret) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const update = (await request.json().catch(() => ({}))) as Update;
  try {
    const db = createAdminClient();
    if (update.callback_query?.data) {
      const cq = update.callback_query;
      const chatId = cq.message?.chat.id;
      const [action, itemId] = cq.data!.split(":");
      const { data: link } = await db.from("telegram_links").select("user_id").eq("chat_id", chatId ?? 0).maybeSingle();
      if (link && itemId && ["like", "dislike", "save"].includes(action)) {
        const patch = action === "save" ? { saved: true } : { liked: action === "like" ? 1 : -1 };
        await db.from("interactions").upsert({ user_id: link.user_id, item_id: itemId, updated_at: new Date().toISOString(), ...patch }, { onConflict: "user_id,item_id" });
        await tg("answerCallbackQuery", { callback_query_id: cq.id, text: action === "save" ? "Salvo" : action === "like" ? "Anotado, vou mostrar mais disso" : "Anotado, vou mostrar menos disso" });
      } else {
        await tg("answerCallbackQuery", { callback_query_id: cq.id, text: "Conta não vinculada" });
      }
    } else if (update.message?.text) {
      const chatId = update.message.chat.id;
      const text = update.message.text.trim();
      if (text.startsWith("/start")) {
        const code = text.split(/\s+/)[1];
        const { data: link } = code ? await db.from("telegram_links").select("user_id").eq("link_code", code).maybeSingle() : { data: null };
        if (!link) {
          await tg("sendMessage", { chat_id: chatId, text: "Para vincular, abra o link que aparece em Conta > Telegram dentro do Pulse." });
        } else {
          await db.from("telegram_links").update({ chat_id: chatId, link_code: null, linked_at: new Date().toISOString() }).eq("user_id", link.user_id);
          await tg("sendMessage", { chat_id: chatId, text: `Pronto, conta vinculada. Você vai receber o briefing todo dia.\n\n${HELP}` });
        }
      } else {
        const { data: link } = await db.from("telegram_links").select("user_id").eq("chat_id", chatId).maybeSingle();
        if (!link) {
          await tg("sendMessage", { chat_id: chatId, text: "Conta não vinculada. Abra Conta > Telegram no Pulse." });
        } else if (text.startsWith("/briefing")) {
          await sendBriefing(db, link.user_id as string, chatId);
        } else if (text.startsWith("/parar") || text.startsWith("/retomar")) {
          const on = text.startsWith("/retomar");
          await db.from("telegram_links").update({ daily: on }).eq("user_id", link.user_id);
          await tg("sendMessage", { chat_id: chatId, text: on ? "Envio diário retomado." : "Envio diário pausado." });
        } else {
          await tg("sendMessage", { chat_id: chatId, text: HELP });
        }
      }
    }
  } catch (e) {
    console.error("telegram webhook", e instanceof Error ? e.message : e);
  }
  // Sempre 200: o Telegram reenvia o mesmo update se receber erro.
  return NextResponse.json({ ok: true });
}
