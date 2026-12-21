"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { CODE_PREFIX, CODE_TTL_SEC, randomToken, type Scope } from "@/lib/oauth";
import { loadAuthRequest, redirectBack } from "@/lib/oauth-server";
import { hashToken } from "@/lib/tokens";

const fields = ["client_id", "redirect_uri", "response_type", "code_challenge", "code_challenge_method", "state", "scope"] as const;
const params = (fd: FormData) => Object.fromEntries(fields.map((k) => [k, fd.get(k) ? String(fd.get(k)) : undefined]));

/** Revalida tudo no servidor: os campos escondidos do formulário não são confiáveis. */
async function context(fd: FormData) {
  const loaded = await loadAuthRequest(params(fd));
  if (!loaded.ok) redirect("/oauth/authorize?erro=" + encodeURIComponent(loaded.error));
  const db = await createClient();
  const { data } = await db.auth.getUser();
  if (!data.user) redirect("/login");
  return { req: loaded.req, user: data.user };
}

export async function approveOAuth(fd: FormData) {
  const { req, user } = await context(fd);
  const scope: Scope = fd.get("access") === "write" ? "write" : "read";
  const code = randomToken(CODE_PREFIX);
  const { error } = await createAdminClient().from("oauth_codes").insert({
    code_hash: hashToken(code),
    client_id: req.clientId,
    user_id: user.id,
    redirect_uri: req.redirectUri,
    code_challenge: req.challenge,
    scope,
    expires_at: new Date(Date.now() + CODE_TTL_SEC * 1000).toISOString(),
  });
  if (error) redirect(redirectBack(req, { error: "server_error" }));
  redirect(redirectBack(req, { code }));
}

export async function denyOAuth(fd: FormData) {
  const { req } = await context(fd);
  redirect(redirectBack(req, { error: "access_denied" }));
}

/** Revoga um aplicativo conectado: os tokens dele deixam de valer na hora. */
export async function revokeOAuthApp(id: string) {
  const db = await createClient();
  await db.from("oauth_tokens").delete().eq("id", id);
  revalidatePath("/account");
}
