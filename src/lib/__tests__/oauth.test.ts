import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { AT_PREFIX, bearerChallenge, parseScope, pkceOk, randomToken, safeNext, scopeString, siteOrigin, validRedirectUri } from "../oauth";

const verifier = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"; // exemplo da RFC 7636
const challenge = createHash("sha256").update(verifier).digest("base64url");

describe("PKCE", () => {
  it("aceita o verificador que gerou o desafio (vetor da RFC 7636)", () => {
    expect(challenge).toBe("E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM");
    expect(pkceOk(verifier, challenge)).toBe(true);
  });
  it("recusa verificador errado, desafio em texto puro e verificador fora do tamanho", () => {
    expect(pkceOk(verifier.replace("d", "e"), challenge)).toBe(false);
    expect(pkceOk(verifier, verifier)).toBe(false);
    expect(pkceOk("curto", createHash("sha256").update("curto").digest("base64url"))).toBe(false);
    expect(pkceOk("a".repeat(129), challenge)).toBe(false);
    expect(pkceOk(verifier + "!", challenge)).toBe(false);
  });
});

describe("redirect_uri", () => {
  it.each(["https://claude.ai/api/mcp/auth_callback", "http://localhost:6274/callback", "http://127.0.0.1:8080/cb", "cursor://anysphere.cursor-deeplink/mcp/auth"])("aceita %s", (u) => {
    expect(validRedirectUri(u)).toBe(true);
  });
  it.each(["http://evil.example/cb", "javascript:alert(1)", "data:text/html,x", "file:///etc/passwd", "https://a.example/cb#frag", "não é url", ""])("recusa %s", (u) => {
    expect(validRedirectUri(u)).toBe(false);
  });
});

describe("escopo e utilitários", () => {
  it("escrita só quando o cliente pede mcp:write", () => {
    expect(parseScope("mcp:read")).toBe("read");
    expect(parseScope(null)).toBe("read");
    expect(parseScope("mcp:read mcp:write")).toBe("write");
    expect(scopeString("write")).toBe("mcp:read mcp:write");
    expect(scopeString("read")).toBe("mcp:read");
  });
  it("safeNext só aceita caminhos do próprio app", () => {
    expect(safeNext("/oauth/authorize?a=1")).toBe("/oauth/authorize?a=1");
    for (const bad of ["//evil.example", "/\\evil.example", "https://evil.example", undefined, 3]) expect(safeNext(bad)).toBe("/");
  });
  it("tokens são aleatórios e têm prefixo", () => {
    const a = randomToken(AT_PREFIX);
    expect(a.startsWith(AT_PREFIX)).toBe(true);
    expect(a).not.toBe(randomToken(AT_PREFIX));
  });
  it("siteOrigin usa a variável de ambiente ou os cabeçalhos do proxy", () => {
    const req = new Request("http://internal:3000/x", { headers: { "x-forwarded-host": "pulse.example", "x-forwarded-proto": "https" } });
    const prev = process.env.NEXT_PUBLIC_SITE_URL;
    delete process.env.NEXT_PUBLIC_SITE_URL;
    expect(siteOrigin(req)).toBe("https://pulse.example");
    process.env.NEXT_PUBLIC_SITE_URL = "https://fixo.example/";
    expect(siteOrigin(req)).toBe("https://fixo.example");
    if (prev === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
    else process.env.NEXT_PUBLIC_SITE_URL = prev;
    expect(bearerChallenge("https://a.b")).toContain('resource_metadata="https://a.b/.well-known/oauth-protected-resource/api/mcp"');
  });
});
