import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

export const AT_PREFIX = "pulse_at_";
export const RT_PREFIX = "pulse_rt_";
export const CODE_PREFIX = "pulse_ac_";
export const CLIENT_PREFIX = "pulse_c_";
export const ACCESS_TTL_SEC = 3600;
export const REFRESH_TTL_SEC = 30 * 86400;
export const CODE_TTL_SEC = 600;

export type Scope = "read" | "write";

export const randomToken = (prefix: string) => prefix + randomBytes(32).toString("base64url");

/** PKCE (S256): o verificador enviado na troca precisa gerar o desafio guardado na autorização. */
export function pkceOk(verifier: string, challenge: string): boolean {
  if (!/^[A-Za-z0-9\-._~]{43,128}$/.test(verifier)) return false;
  const expected = Buffer.from(createHash("sha256").update(verifier).digest("base64url"));
  const given = Buffer.from(challenge);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

export const parseScope = (s?: string | null): Scope => (s?.split(/\s+/).includes("mcp:write") ? "write" : "read");
export const scopeString = (s: Scope) => (s === "write" ? "mcp:read mcp:write" : "mcp:read");

/** https em qualquer lugar, http só em loopback (apps de computador) e esquemas próprios (cursor://); nunca esquemas executáveis. */
export function validRedirectUri(u: string): boolean {
  try {
    const x = new URL(u);
    if (x.hash) return false;
    if (["javascript:", "data:", "vbscript:", "file:", "blob:", "about:"].includes(x.protocol)) return false;
    if (x.protocol === "http:") return ["localhost", "127.0.0.1", "[::1]"].includes(x.hostname);
    return true;
  } catch {
    return false;
  }
}

/** Endereço público do app: variável de ambiente, ou o que a hospedagem repassa. */
export function siteOrigin(req: Request): string {
  const env = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/+$/, "");
  if (env) return env;
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  const proto = req.headers.get("x-forwarded-proto") ?? (host?.startsWith("localhost") || host?.startsWith("127.") ? "http" : "https");
  return host ? `${proto}://${host}` : new URL(req.url).origin;
}

/** Cabeçalho que ensina o cliente MCP a descobrir o servidor de autorização (RFC 9728). */
export const bearerChallenge = (origin: string) => `Bearer resource_metadata="${origin}/.well-known/oauth-protected-resource/api/mcp"`;

export const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, MCP-Protocol-Version",
} as const;

/** Só caminhos do próprio app: evita redirecionar para outro site depois do login. */
export const safeNext = (v: unknown): string => (typeof v === "string" && v.startsWith("/") && !v.startsWith("//") && !v.startsWith("/\\") ? v : "/");
