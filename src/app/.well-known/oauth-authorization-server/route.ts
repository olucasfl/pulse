import { NextResponse } from "next/server";
import { CORS, siteOrigin } from "@/lib/oauth";

/** RFC 8414: onde pedir autorização, trocar o código e registrar o cliente. */
export function GET(request: Request) {
  const o = siteOrigin(request);
  return NextResponse.json(
    {
      issuer: o,
      authorization_endpoint: `${o}/oauth/authorize`,
      token_endpoint: `${o}/api/oauth/token`,
      registration_endpoint: `${o}/api/oauth/register`,
      response_types_supported: ["code"],
      grant_types_supported: ["authorization_code", "refresh_token"],
      code_challenge_methods_supported: ["S256"],
      token_endpoint_auth_methods_supported: ["none"],
      scopes_supported: ["mcp:read", "mcp:write"],
    },
    { headers: { ...CORS, "Cache-Control": "public, max-age=300" } },
  );
}
export const OPTIONS = () => new NextResponse(null, { status: 204, headers: CORS });
