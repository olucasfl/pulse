import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { AT_PREFIX, ACCESS_TTL_SEC, CORS, REFRESH_TTL_SEC, RT_PREFIX, pkceOk, randomToken, scopeString, type Scope } from "@/lib/oauth";
import { hashToken } from "@/lib/tokens";
import { clientIp, limited } from "@/lib/ratelimit";

const H = { ...CORS, "Cache-Control": "no-store", Pragma: "no-cache" };
const fail = (error: string, description: string, status = 400) => NextResponse.json({ error, error_description: description }, { status, headers: H });
const iso = (sec: number) => new Date(Date.now() + sec * 1000).toISOString();

type Db = ReturnType<typeof createAdminClient>;

async function issue(db: Db, base: { user_id: string; client_id: string; scope: Scope; code_hash?: string | null }, replaceId?: string) {
  const access = randomToken(AT_PREFIX);
  const refresh = randomToken(RT_PREFIX);
  const row = {
    access_hash: hashToken(access),
    refresh_hash: hashToken(refresh),
    access_expires_at: iso(ACCESS_TTL_SEC),
    refresh_expires_at: iso(REFRESH_TTL_SEC),
    last_used_at: new Date().toISOString(),
  };
  const { error } = replaceId
    ? await db.from("oauth_tokens").update(row).eq("id", replaceId)
    : await db.from("oauth_tokens").insert({ ...base, ...row });
  if (error) return fail("server_error", "Não foi possível emitir o token.", 500);
  return NextResponse.json(
    { access_token: access, token_type: "Bearer", expires_in: ACCESS_TTL_SEC, refresh_token: refresh, scope: scopeString(base.scope) },
    { headers: H },
  );
}

export async function POST(request: NextRequest) {
  if (limited(`tok:${clientIp(request)}`, 60)) return fail("too_many_requests", "Muitas tentativas. Aguarde um minuto.", 429);
  const ct = request.headers.get("content-type") ?? "";
  const p: Record<string, string> = ct.includes("json")
    ? Object.fromEntries(Object.entries((await request.json().catch(() => ({}))) as Record<string, unknown>).map(([k, v]) => [k, String(v)]))
    : Object.fromEntries([...(await request.formData().catch(() => new FormData())).entries()].map(([k, v]) => [k, String(v)]));
  const db = createAdminClient();

  if (p.grant_type === "authorization_code") {
    const { code, redirect_uri, client_id, code_verifier } = p;
    if (!code || !redirect_uri || !client_id || !code_verifier) return fail("invalid_request", "Faltam parâmetros (code, redirect_uri, client_id, code_verifier).");
    const code_hash = hashToken(code);
    const { data: row } = await db.from("oauth_codes").select("*").eq("code_hash", code_hash).maybeSingle();
    if (!row || row.client_id !== client_id) return fail("invalid_grant", "Código inválido.");
    if (row.used) {
      // Código reutilizado: provavelmente interceptado. Derruba os tokens que ele gerou.
      await db.from("oauth_tokens").delete().eq("code_hash", code_hash);
      return fail("invalid_grant", "Código já utilizado.");
    }
    if (new Date(row.expires_at as string).getTime() < Date.now()) return fail("invalid_grant", "Código expirado.");
    if (row.redirect_uri !== redirect_uri) return fail("invalid_grant", "redirect_uri diferente do usado na autorização.");
    if (!pkceOk(code_verifier, row.code_challenge as string)) return fail("invalid_grant", "code_verifier não confere (PKCE).");
    // Marca como usado só se ainda não estava: duas trocas simultâneas não geram dois tokens.
    const { data: claimed } = await db.from("oauth_codes").update({ used: true }).eq("code_hash", code_hash).eq("used", false).select("code_hash");
    if (!claimed || claimed.length !== 1) return fail("invalid_grant", "Código já utilizado.");
    return issue(db, { user_id: row.user_id as string, client_id, scope: row.scope as Scope, code_hash });
  }

  if (p.grant_type === "refresh_token") {
    const { refresh_token, client_id } = p;
    if (!refresh_token || !client_id) return fail("invalid_request", "Faltam parâmetros (refresh_token, client_id).");
    const { data: row } = await db.from("oauth_tokens").select("*").eq("refresh_hash", hashToken(refresh_token)).maybeSingle();
    if (!row || row.client_id !== client_id) return fail("invalid_grant", "Refresh token inválido.");
    if (new Date(row.refresh_expires_at as string).getTime() < Date.now()) return fail("invalid_grant", "Refresh token expirado.");
    // Rotaciona: o refresh antigo deixa de valer assim que o novo par é gravado.
    return issue(db, { user_id: row.user_id as string, client_id, scope: row.scope as Scope }, row.id as string);
  }

  return fail("unsupported_grant_type", "Use authorization_code ou refresh_token.");
}
export const OPTIONS = () => new NextResponse(null, { status: 204, headers: CORS });
