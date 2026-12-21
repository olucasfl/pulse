import { createAdminClient } from "@/lib/supabase/admin";

export interface AuthRequest {
  clientId: string;
  clientName: string;
  redirectUri: string;
  challenge: string;
  state: string | null;
  requested: string | null;
}

type Params = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/** Valida o pedido de autorização. Se o cliente ou o redirect_uri não conferem, NUNCA redireciona: mostra erro. */
export async function loadAuthRequest(p: Params): Promise<{ ok: true; req: AuthRequest } | { ok: false; error: string }> {
  const clientId = one(p.client_id);
  const redirectUri = one(p.redirect_uri);
  if (!clientId || !redirectUri) return { ok: false, error: "O aplicativo não enviou client_id ou redirect_uri." };
  const { data: client } = await createAdminClient().from("oauth_clients").select("client_id, client_name, redirect_uris").eq("client_id", clientId).maybeSingle();
  if (!client) return { ok: false, error: "Aplicativo desconhecido. Ele precisa se registrar antes." };
  if (!(client.redirect_uris as string[]).includes(redirectUri)) return { ok: false, error: "O endereço de retorno não é o que o aplicativo registrou." };
  if (one(p.response_type) !== "code") return { ok: false, error: "Só o fluxo de código de autorização é aceito." };
  const challenge = one(p.code_challenge);
  if (!challenge || one(p.code_challenge_method) !== "S256") return { ok: false, error: "O aplicativo precisa usar PKCE (S256)." };
  return {
    ok: true,
    req: { clientId, clientName: client.client_name as string, redirectUri, challenge, state: one(p.state) ?? null, requested: one(p.scope) ?? null },
  };
}

export function redirectBack(req: AuthRequest, params: Record<string, string>): string {
  const u = new URL(req.redirectUri);
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
  if (req.state) u.searchParams.set("state", req.state);
  return u.toString();
}
