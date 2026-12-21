import { NextResponse, type NextRequest } from "next/server";
import { makeBackend } from "@/lib/mcp/tools";
import { handleRpc } from "@/lib/mcp/protocol";
import { createAdminClient } from "@/lib/supabase/admin";
import { hashToken, TOKEN_PREFIX } from "@/lib/tokens";
import { AT_PREFIX, bearerChallenge, CORS, siteOrigin } from "@/lib/oauth";
import { clientIp, limited } from "@/lib/ratelimit";

type TokenRow = { id: string; user_id: string; scope: string };

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: CORS });

const tooMany = () => NextResponse.json({ error: "too_many_requests" }, { status: 429, headers: { "Retry-After": "60", ...CORS } });

export const maxDuration = 60;

export async function POST(request: NextRequest) {
  const auth = request.headers.get("authorization") ?? "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  const ip = clientIp(request);
  // 401 com a dica de descoberta: é assim que o claude.ai e outros clientes OAuth descobrem como conectar.
  const unauthorized = () =>
    NextResponse.json({ error: "unauthorized" }, { status: 401, headers: { "WWW-Authenticate": bearerChallenge(siteOrigin(request)), ...CORS } });

  if (!token.startsWith(TOKEN_PREFIX)) {
    if (token && limited(`bad:${ip}`, 30)) return tooMany();
    return unauthorized();
  }
  const db = createAdminClient();
  let row: TokenRow | null = null;
  let oauth = false;
  if (token.startsWith(AT_PREFIX)) {
    const { data } = await db.from("oauth_tokens").select("id, user_id, scope, access_expires_at").eq("access_hash", hashToken(token)).maybeSingle();
    if (data && new Date(data.access_expires_at as string).getTime() > Date.now()) {
      row = data as unknown as TokenRow | null;
      oauth = true;
    }
  } else {
    const { data } = await db.from("api_tokens").select("id, user_id, scope").eq("token_hash", hashToken(token)).maybeSingle();
    row = data as unknown as TokenRow | null;
  }
  if (!row) {
    if (limited(`bad:${ip}`, 30)) return tooMany();
    return unauthorized();
  }
  if (limited(`tok:${row.id}`, 120)) return tooMany();
  void db.from(oauth ? "oauth_tokens" : "api_tokens").update({ last_used_at: new Date().toISOString() }).eq("id", row.id);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "JSON inválido" } }, 400);
  }
  const backend = makeBackend(db, row.user_id, row.scope === "write" ? "write" : "read");

  if (Array.isArray(body)) {
    const out = (await Promise.all(body.map((m) => handleRpc(m, backend)))).filter((r) => r !== null);
    return out.length ? json(out) : new NextResponse(null, { status: 202 });
  }
  const res = await handleRpc(body as never, backend);
  return res === null ? new NextResponse(null, { status: 202 }) : json(res);
}

/** Alguns clientes (claude.ai) sondam com GET antes de qualquer POST: sem token, também respondemos 401 com a dica de descoberta. */
function probe(request: NextRequest) {
  if (!(request.headers.get("authorization") ?? "").startsWith("Bearer "))
    return NextResponse.json({ error: "unauthorized" }, { status: 401, headers: { "WWW-Authenticate": bearerChallenge(siteOrigin(request)), ...CORS } });
  return new NextResponse(null, { status: 405, headers: { Allow: "POST", ...CORS } });
}
export const GET = probe;
export const DELETE = probe;

export const OPTIONS = () => new NextResponse(null, { status: 204, headers: CORS });
