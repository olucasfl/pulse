import { NextResponse, type NextRequest } from "next/server";
import { makeBackend } from "@/lib/mcp/tools";
import { handleRpc } from "@/lib/mcp/protocol";
import { createAdminClient } from "@/lib/supabase/admin";
import { hashToken, TOKEN_PREFIX } from "@/lib/tokens";

const json = (body: unknown, status = 200) => NextResponse.json(body, { status });

export async function POST(request: NextRequest) {
  const auth = request.headers.get("authorization") ?? "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  if (!token.startsWith(TOKEN_PREFIX)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401, headers: { "WWW-Authenticate": 'Bearer realm="pulse"' } });
  }
  const db = createAdminClient();
  const { data: row } = await db.from("api_tokens").select("id, user_id").eq("token_hash", hashToken(token)).maybeSingle();
  if (!row) return NextResponse.json({ error: "unauthorized" }, { status: 401, headers: { "WWW-Authenticate": 'Bearer realm="pulse"' } });
  void db.from("api_tokens").update({ last_used_at: new Date().toISOString() }).eq("id", row.id);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "JSON inválido" } }, 400);
  }
  const backend = makeBackend(db, row.user_id as string);

  if (Array.isArray(body)) {
    const out = (await Promise.all(body.map((m) => handleRpc(m, backend)))).filter((r) => r !== null);
    return out.length ? json(out) : new NextResponse(null, { status: 202 });
  }
  const res = await handleRpc(body as never, backend);
  return res === null ? new NextResponse(null, { status: 202 }) : json(res);
}

export function GET() {
  return new NextResponse(null, { status: 405, headers: { Allow: "POST" } });
}
