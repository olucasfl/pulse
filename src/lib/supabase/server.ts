import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { cache } from "react";
import { createLocalClient } from "@/lib/local/client";
import { isLocalMode, LOCAL_COOKIE } from "@/lib/local/mode";

/** Um cliente por requisição: layout e página compartilham a mesma conferência de login (antes eram 3 idas ao Supabase). */
export const createClient = cache(async () => {
  const store = await cookies();

  if (isLocalMode()) {
    return createLocalClient(
      {
        get: (name) => store.get(name)?.value,
        set: (name, value, maxAge) => store.set(name, value, { httpOnly: true, sameSite: "lax", path: "/", maxAge }),
        delete: (name) => store.delete(name),
      },
      LOCAL_COOKIE,
    );
  }

  const client = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => store.getAll(),
      setAll(list) {
        try {
          list.forEach(({ name, value, options }) => store.set(name, value, options));
        } catch {
          // Chamado de um Server Component: a sessão é renovada pelo proxy.
        }
      },
    },
  });

  // getUser() sem argumento é lembrado durante a requisição; entrar, sair ou mudar o usuário esquece.
  const auth = client.auth;
  const getUser = auth.getUser.bind(auth);
  let cached: ReturnType<typeof getUser> | undefined;
  auth.getUser = (jwt?: string) => (jwt ? getUser(jwt) : (cached ??= getUser()));
  for (const name of ["signInWithPassword", "signUp", "signOut", "signInAnonymously", "updateUser", "exchangeCodeForSession", "verifyOtp", "setSession"] as const) {
    const orig = (auth[name] as (...a: unknown[]) => unknown).bind(auth);
    (auth as unknown as Record<string, unknown>)[name] = (...a: unknown[]) => { cached = undefined; return orig(...a); };
  }
  return client;
});
