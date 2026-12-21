import { headers } from "next/headers";
import { removeTopic, revokeApiToken, setTelegramDaily, signOut, startTelegramLink, unlinkTelegram } from "@/lib/actions";
import { revokeOAuthApp } from "@/lib/oauth-actions";
import { createClient } from "@/lib/supabase/server";
import { TopicForm } from "@/components/topic-form";
import { loadTopics, WEIGHT_LABEL } from "@/lib/topics";
import { TokenForm } from "@/components/token-form";
import { UpgradeForm } from "@/components/upgrade-form";

const card = "rounded-xl border border-ln bg-sf p-4";
const pill = "min-h-11 rounded-lg border border-ln px-4 font-semibold hover:bg-sf2";

export default async function AccountPage() {
  const db = await createClient();
  const { data: auth } = await db.auth.getUser();
  const user = auth.user!;
  const [topics, { data: link }, { data: tokens }, { data: apps }, { data: clients }] = await Promise.all([
    loadTopics(db, user.id),
    db.from("telegram_links").select("link_code, chat_id, daily").eq("user_id", user.id).maybeSingle(),
    db.from("api_tokens").select("id, name, scope, created_at, last_used_at").order("created_at", { ascending: false }),
    db.from("oauth_tokens").select("id, client_id, scope, created_at, last_used_at").eq("user_id", user.id).order("created_at", { ascending: false }),
    db.from("oauth_clients").select("client_id, client_name"),
  ]);
  const clientName = new Map((clients ?? []).map((c) => [c.client_id as string, c.client_name as string]));

  const h = await headers();
  const origin = process.env.NEXT_PUBLIC_SITE_URL ?? `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
  const bot = process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME;
  const linked = link?.chat_id != null;

  return (
    <main className="mx-auto grid max-w-2xl grid-cols-[minmax(0,1fr)] gap-6">
      <h1 className="pt-6 text-3xl font-bold tracking-tight">Conta</h1>

      <section className={card}>
        <h2 className="font-semibold">{user.is_anonymous ? "Você está sem conta" : user.email}</h2>
        {user.is_anonymous ? (
          <>
            <p className="mb-3 mt-1 text-sm text-mu">Seus salvos e avaliações ficam só neste aparelho. Crie uma conta para não perdê-los e usar em outro lugar.</p>
            <UpgradeForm />
          </>
        ) : (
          <form action={signOut} className="mt-3"><button className={pill}>Sair</button></form>
        )}
      </section>

      <section className={card} aria-labelledby="assuntos">
        <h2 id="assuntos" className="font-semibold">Assuntos</h2>
        <p className="mb-3 mt-1 text-sm text-mu">Diga o que você quer ver mais ou menos. O Pulse procura o assunto no título, no resumo e na fonte. &quot;Nunca mostrar&quot; esconde o item de vez. Um assistente conectado por MCP também pode mexer aqui.</p>
        <TopicForm />
        {topics.length > 0 && (
          <ul className="mt-3 divide-y divide-ln">
            {topics.map((t) => (
              <li key={t.topic} className="flex items-center gap-3 py-2">
                <p className="min-w-0 flex-1 truncate font-semibold">{t.topic}</p>
                <span className="shrink-0 text-xs text-mu">{WEIGHT_LABEL[t.weight]}</span>
                <form action={removeTopic.bind(null, t.topic)}><button aria-label={`Remover o assunto ${t.topic}`} className="min-h-11 rounded-xl px-3 text-sm text-mu hover:bg-sf2">Remover</button></form>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={card}>
        <h2 className="font-semibold">Telegram</h2>
        <p className="mb-3 mt-1 text-sm text-mu">Receba o briefing todo dia no Telegram e avalie ou salve direto na conversa.</p>
        {!bot ? (
          <p className="text-sm text-mu">Indisponível: o bot do Telegram não está configurado neste servidor.</p>
        ) : linked ? (
          <div className="flex flex-wrap gap-2">
            <form action={setTelegramDaily.bind(null, !link!.daily)}><button className={pill}>{link!.daily ? "Pausar envio diário" : "Retomar envio diário"}</button></form>
            <form action={unlinkTelegram}><button className={pill}>Desconectar</button></form>
          </div>
        ) : link?.link_code ? (
          <a href={`https://t.me/${bot}?start=${link.link_code}`} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center rounded-lg bg-tx px-5 font-semibold text-bg">Abrir no Telegram e confirmar</a>
        ) : (
          <form action={startTelegramLink}><button className="min-h-11 rounded-lg bg-tx px-5 font-semibold text-bg">Conectar Telegram</button></form>
        )}
      </section>

      <section className={card}>
        <h2 className="font-semibold">Assistentes de IA (MCP)</h2>
        <p className="mb-3 mt-1 text-sm text-mu">
          Opcional. O Pulse já funciona sozinho. Se quiser, conecte um assistente para conversar com o seu briefing e a sua biblioteca. Clientes como o Claude se conectam só com o endereço abaixo: você entra na sua conta e autoriza, sem colar código. Quem preferir pode criar um código de acesso manual.
        </p>
        <p className="mb-2 font-mono text-xs text-mu">Endereço do servidor: {origin}/api/mcp</p>
        <TokenForm serverUrl={`${origin}/api/mcp`} />
        {(tokens ?? []).length > 0 && (
          <ul className="mt-4 divide-y divide-ln">
            {tokens!.map((t) => (
              <li key={t.id as string} className="flex items-center gap-3 py-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{t.name as string}</p>
                  <p className="text-xs text-mu">{t.scope === "write" ? "ler e alterar preferências" : "só leitura"} · {t.last_used_at ? `usado em ${new Date(t.last_used_at as string).toLocaleDateString("pt-BR")}` : "nunca usado"}</p>
                </div>
                <form action={revokeApiToken.bind(null, t.id as string)}><button className="min-h-11 rounded-xl px-3 text-sm text-mu hover:bg-sf2">Revogar</button></form>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={card} aria-labelledby="apps-conectados">
        <h2 id="apps-conectados" className="font-semibold">Apps conectados</h2>
        <p className="mb-1 mt-1 text-sm text-mu">Aplicativos que você autorizou por login. Revogar corta o acesso na hora.</p>
        {(apps ?? []).length === 0 ? (
          <p className="text-sm text-mu">Nenhum app conectado.</p>
        ) : (
          <ul className="divide-y divide-ln">
            {apps!.map((a) => {
              const name = clientName.get(a.client_id as string) ?? "Aplicativo";
              return (
                <li key={a.id as string} className="flex items-center gap-3 py-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{name}</p>
                    <p className="text-xs text-mu">{a.scope === "write" ? "ler e alterar preferências" : "só leitura"} · conectado em {new Date(a.created_at as string).toLocaleDateString("pt-BR")}</p>
                  </div>
                  <form action={revokeOAuthApp.bind(null, a.id as string)}><button aria-label={`Revogar acesso de ${name}`} className="min-h-11 rounded-xl px-3 text-sm text-mu hover:bg-sf2">Revogar</button></form>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </main>
  );
}
