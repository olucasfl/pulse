import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { loadAuthRequest } from "@/lib/oauth-server";
import { parseScope } from "@/lib/oauth";
import { approveOAuth, denyOAuth } from "@/lib/oauth-actions";

export const metadata = { title: "Autorizar acesso · Pulse" };
const KEYS = ["client_id", "redirect_uri", "response_type", "code_challenge", "code_challenge_method", "state", "scope"];

export default async function AuthorizePage({ searchParams }: PageProps<"/oauth/authorize">) {
  const sp = await searchParams;
  const shell = (children: React.ReactNode) => (
    <main className="mx-auto grid min-h-screen max-w-md content-center gap-6 px-6 py-10">
      <div className="flex items-center gap-2.5">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icons/icon-192.png" alt="" className="size-9 rounded-lg" />
        <span className="text-xl font-bold tracking-tight">Pulse</span>
      </div>
      {children}
    </main>
  );

  const erro = typeof sp.erro === "string" ? sp.erro : null;
  const loaded = erro ? ({ ok: false, error: erro } as const) : await loadAuthRequest(sp);
  if (!loaded.ok)
    return shell(
      <>
        <h1 className="text-3xl font-bold">Não foi possível autorizar</h1>
        <p role="alert" className="rounded-lg border border-warn px-3 py-2 text-warn">{loaded.error}</p>
        <p className="text-mu">Volte ao aplicativo e tente conectar de novo.</p>
      </>,
    );

  const db = await createClient();
  const { data } = await db.auth.getUser();
  if (!data.user) {
    const qs = new URLSearchParams(Object.entries(sp).flatMap(([k, v]) => (typeof v === "string" ? [[k, v]] : [])));
    redirect(`/login?next=${encodeURIComponent(`/oauth/authorize?${qs}`)}`);
  }

  const { req } = loaded;
  const wantsWrite = parseScope(req.requested) === "write";
  const host = new URL(req.redirectUri).host || new URL(req.redirectUri).protocol;
  return shell(
    <>
      <div>
        <p className="kicker">Pedido de acesso</p>
        <h1 className="mt-2 text-3xl font-bold leading-tight">{req.clientName} quer acessar o seu Pulse</h1>
        <p className="mt-2 text-mu">Conectado como {data.user.email ?? "visitante"}. Depois de permitir, você volta para <b className="text-tx">{host}</b>.</p>
      </div>
      <form className="grid gap-5">
        {KEYS.map((k) => (typeof sp[k] === "string" ? <input key={k} type="hidden" name={k} value={sp[k] as string} /> : null))}
        <fieldset className="grid gap-2">
          <legend className="mb-1 text-sm font-semibold">O que ele pode fazer</legend>
          <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-ln p-3 has-[:checked]:border-tx">
            <input type="radio" name="access" value="read" defaultChecked={!wantsWrite} className="mt-1" />
            <span><b>Só ler</b><br /><span className="text-sm text-mu">Ver o briefing, o feed, a busca e os detalhes dos itens.</span></span>
          </label>
          <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-ln p-3 has-[:checked]:border-tx">
            <input type="radio" name="access" value="write" defaultChecked={wantsWrite} className="mt-1" />
            <span><b>Ler, avaliar e salvar</b><br /><span className="text-sm text-mu">Também marcar gostei, não quero ver e salvar itens, o que muda o seu feed.</span></span>
          </label>
        </fieldset>
        <p className="text-sm text-mu">Ele nunca vê a sua senha e não acessa outras contas. Você pode revogar quando quiser, em Conta.</p>
        <div className="grid gap-2 sm:grid-cols-2">
          <button formAction={approveOAuth} className="btn-primary">Permitir</button>
          <button formAction={denyOAuth} className="btn-ghost">Negar</button>
        </div>
      </form>
    </>,
  );
}
