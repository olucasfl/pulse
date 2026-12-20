import { NextResponse, type NextRequest } from "next/server";
import { getBriefing } from "@/lib/data";
import { createAdminClient } from "@/lib/supabase/admin";
import { hashToken, TOKEN_PREFIX } from "@/lib/tokens";

/**
 * Briefing do dia em JSON pequeno, para widgets de tela inicial (Scriptable no iOS, KWGT no Android).
 * Aceita só token de LEITURA: o endereço com ?token= acaba em log e em print, então um token que
 * escreve nunca entra por aqui.
 */
export async function GET(request: NextRequest) {
  const auth = request.headers.get("authorization") ?? "";
  const token = (auth.startsWith("Bearer ") ? auth.slice(7) : request.nextUrl.searchParams.get("token") ?? "").trim();
  const deny = () => NextResponse.json({ error: "unauthorized" }, { status: 401, headers: { "Cache-Control": "no-store" } });
  if (!token.startsWith(TOKEN_PREFIX)) return deny();
  const db = createAdminClient();
  const { data: row } = await db.from("api_tokens").select("id, user_id, scope").eq("token_hash", hashToken(token)).maybeSingle();
  if (!row || row.scope !== "read") return deny();
  void db.from("api_tokens").update({ last_used_at: new Date().toISOString() }).eq("id", row.id);
  const { briefing } = await getBriefing(db, row.user_id as string);
  return NextResponse.json(
    {
      generatedAt: new Date().toISOString(),
      items: briefing.map((e) => ({ id: e.id, tipo: e.kind, titulo: e.title, fonte: e.sourceTitle, link: e.url })),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
