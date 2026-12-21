import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isLocalMode, LOCAL_COOKIE } from "@/lib/local/mode";

const PUBLIC_PATHS = ["/login", "/signup", "/auth", "/api/cron", "/api/mcp", "/api/oauth", "/.well-known", "/oauth/authorize", "/api/widget", "/api/health", "/api/telegram", "/offline", "/brand", "/sw.js", "/manifest.webmanifest"];

/** Renova a sessão e manda quem não está logado para /login. */
export async function updateSession(request: NextRequest) {
  if (isLocalMode()) return localGate(request);
  let response = NextResponse.next({ request });
  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(list) {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  // getClaims confere a assinatura do token localmente (chaves públicas em cache) e só vai à rede se precisar.
  const { data: claims } = await supabase.auth.getClaims();
  const data = { user: claims?.claims?.sub ? { id: claims.claims.sub } : null };
  const path = request.nextUrl.pathname;
  const isPublic = PUBLIC_PATHS.some((p) => path === p || path.startsWith(p + "/"));

  if (!data.user && !isPublic) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    return NextResponse.redirect(url);
  }
  if (data.user && (path === "/login" || path === "/signup")) {
    const url = request.nextUrl.clone();
    url.pathname = "/";
    return NextResponse.redirect(url);
  }
  return response;
}

/**
 * Modo local: o proxy pode rodar em outro processo e o banco embutido aceita um só,
 * então aqui só olhamos se existe cookie. Quem valida a sessão de verdade é o layout do app.
 */
function localGate(request: NextRequest) {
  const path = request.nextUrl.pathname;
  const isPublic = PUBLIC_PATHS.some((p) => path === p || path.startsWith(p + "/"));
  const hasCookie = request.cookies.has(LOCAL_COOKIE);
  if (!hasCookie && !isPublic) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    return NextResponse.redirect(url);
  }
  return NextResponse.next({ request });
}
