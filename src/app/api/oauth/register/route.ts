import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { CLIENT_PREFIX, CORS, randomToken, validRedirectUri } from "@/lib/oauth";
import { clientIp, limited } from "@/lib/ratelimit";

const fail = (error: string, description: string, status = 400) =>
  NextResponse.json({ error, error_description: description }, { status, headers: { ...CORS, "Cache-Control": "no-store" } });

/** RFC 7591: cada aplicativo (claude.ai, Cursor...) se registra sozinho. Cliente público: sem segredo, a segurança vem do PKCE. */
export async function POST(request: NextRequest) {
  if (limited(`reg:${clientIp(request)}`, 20)) return fail("too_many_requests", "Muitas tentativas. Aguarde um minuto.", 429);
  let body: { client_name?: unknown; redirect_uris?: unknown };
  try {
    body = await request.json();
  } catch {
    return fail("invalid_client_metadata", "JSON inválido");
  }
  const uris = body.redirect_uris;
  if (!Array.isArray(uris) || uris.length < 1 || uris.length > 10 || !uris.every((u) => typeof u === "string" && validRedirectUri(u)))
    return fail("invalid_redirect_uri", "redirect_uris deve ter de 1 a 10 endereços https (ou http em localhost, ou esquema do aplicativo).");
  const name = typeof body.client_name === "string" && body.client_name.trim() ? body.client_name.trim().slice(0, 100) : "Aplicativo sem nome";

  const client_id = randomToken(CLIENT_PREFIX).slice(0, 40);
  const { error } = await createAdminClient().from("oauth_clients").insert({ client_id, client_name: name, redirect_uris: uris });
  if (error) return fail("server_error", "Não foi possível registrar o aplicativo.", 500);
  return NextResponse.json(
    { client_id, client_name: name, redirect_uris: uris, grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], token_endpoint_auth_method: "none" },
    { status: 201, headers: { ...CORS, "Cache-Control": "no-store" } },
  );
}
export const OPTIONS = () => new NextResponse(null, { status: 204, headers: CORS });
