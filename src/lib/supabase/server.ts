import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { createLocalClient } from "@/lib/local/client";
import { isLocalMode, LOCAL_COOKIE } from "@/lib/local/mode";

export async function createClient() {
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

  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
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
}
