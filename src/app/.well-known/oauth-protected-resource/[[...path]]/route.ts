import { NextResponse } from "next/server";
import { CORS, siteOrigin } from "@/lib/oauth";

/** RFC 9728: diz ao cliente MCP quem autoriza o acesso a /api/mcp. */
export function GET(request: Request) {
  const origin = siteOrigin(request);
  return NextResponse.json(
    { resource: `${origin}/api/mcp`, authorization_servers: [origin], scopes_supported: ["mcp:read", "mcp:write"], bearer_methods_supported: ["header"], resource_name: "Pulse" },
    { headers: { ...CORS, "Cache-Control": "public, max-age=300" } },
  );
}
export const OPTIONS = () => new NextResponse(null, { status: 204, headers: CORS });
