import { NextResponse, type NextRequest } from "next/server";
import { makeBackend } from "@/lib/mcp/tools";
import { handleRpc } from "@/lib/mcp/protocol";
import { createAdminClient } from "@/lib/supabase/admin";
import { hashToken, TOKEN_PREFIX } from "@/lib/tokens";

// Limites em memória (por instância): freiam laço de IA e tentativa de adivinhar token.
const hits = new Map<string, { n: number; reset: number }>();
function limited(key: string, max: number) {
  const now = Date.now();
  const h = hits.get(key);
  if (!h || h.reset < now) {
    if (hits.size > 5000) hits.clear();
    hits.set(key, { n: 1, reset: now + 60_000 });
    return false;
  }
  return ++h.n > max;
}
const tooMany = () => NextResponse.json({ error: "too_many_requests" }, { status: 429, headers: { "Retry-After": "60" } });

const json = (body: unknown, status = 200) => NextResponse.json(body, { status });

export async function POST(request: NextRequest) {
  const auth = request.headers.get("authorization") ?? "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  const ip = (request.headers.get("x-forwarded-for") ?? "local").split(",")[0].trim();
  if (!token.startsWith(TOKEN_PREFIX)) {
    if (limited(`bad:${ip}`, 30)) return tooMany();
    return NextResponse.json({ error: "unauthorized" }, { status: 401, headers: { "WWW-Authenticate": 'Bearer realm="pulse"' } });
  }
  const db = createAdminClient();
  const { data: row } = await db.from("api_tokens").select("id, user_id, scope").eq("token_hash", hashToken(token)).maybeSingle();
  if (!row && limited(`bad:${ip}`, 30)) return tooMany();
  if (!row) return NextResponse.json({ error: "unauthorized" }, { status: 401, headers: { "WWW-Authenticate": 'Bearer realm="pulse"' } });
  if (limited(`tok:${row.id}`, 120)) return tooMany();
  void db.from("api_tokens").update({ last_used_at: new Date().toISOString() }).eq("id", row.id);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "JSON inválido" } }, 400);
  }
  const backend = makeBackend(db, row.user_id as string, row.scope === "write" ? "write" : "read");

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
