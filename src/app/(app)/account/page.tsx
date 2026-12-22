import { headers } from "next/headers";
import { clearLearned, removeTopic, revokeApiToken, setTelegramDaily, startTelegramLink, unlinkTelegram } from "@/lib/actions";
import { revokeOAuthApp } from "@/lib/oauth-actions";
import { createClient } from "@/lib/supabase/server";
import { TopicForm } from "@/components/topic-form";
import { loadTopics, WEIGHT_LABEL } from "@/lib/topics";
import { loadPrefs, loadProfile } from "@/lib/data";
import { INTERESTS, VOLUMES, LANGS } from "@/lib/onboarding";
import Link from "next/link";
import { SignOutButton } from "@/components/user-menu";
import type { ReactNode } from "react";
import { PageHeader } from "@/components/page-header";
import { firstName } from "@/lib/name";
import { ClientTabs } from "@/components/client-tabs";
import { TokenForm } from "@/components/token-form";
import { UpgradeForm } from "@/components/upgrade-form";

const pill = "btn-ghost";
const row = "flex items-center gap-3 rounded-2xl border border-ln bg-sf p-4";
const quiet = "min-h-11 flex-none rounded-full px-4 text-sm text-mu hover:bg-sf2 hover:text-tx";

function Section({ id, title, sub, children }: { id: string; title: string; sub?: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-t`} className="scroll-mt-8">
      <h2 id={`${id}-t`} className="text-2xl font-bold tracking-tight md:text-3xl">{title}</h2>
      {sub && <p className="mt-2 max-w-xl text-mu">{sub}</p>}
      <div className="mt-5">{children}</div>
    </section>
  );
}

export default async function AccountPage({ searchParams }: PageProps<"/account">) {
  const sp = await searchParams;
  const aba = sp.aba === "aprendeu" || sp.aba === "conectar" ? sp.aba : "perfil";
  const db = await createClient();
  const { data: auth } = await db.auth.getUser();
  const user = auth.user!;
  const [prefs, topics, profile, { data: link }, { data: tokens }, { data: apps }, { data: clients }] = await Promise.all([
    loadPrefs(db, user.id),
    loadTopics(db, user.id),
    loadProfile(db, user.id),
    db.from("telegram_links").select("link_code, chat_id, daily").eq("user_id", user.id).maybeSingle(),
    db.from("api_tokens").select("id, name, scope, created_at, last_used_at").order("created_at", { ascending: false }),
    db.from("oauth_tokens").select("id, client_id, scope, created_at, last_used_at").eq("user_id", user.id).order("created_at", { ascending: false }),
    db.from("oauth_clients").select("client_id, client_name"),
  ]);
  const clientName = new Map((clients ?? []).map((c) => [c.client_id as string, c.client_name as string]));

  const name = firstName(user);
  const h = await headers();
  const origin = process.env.NEXT_PUBLIC_SITE_URL ?? `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
  const bot = process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME;
  const linked = link?.chat_id != null;
  const TABS = [["perfil", "Perfil e assuntos"], ["aprendeu", "O que o Pulse aprendeu"], ["conectar", "Conectar"]] as const;

  return (
    <main className="mx-auto max-w-5xl pt-2">
      <PageHeader kicker="Sua conta" title={name ? `Olá, ${name}.` : "Olá."} sub={user.is_anonymous ? "Você está entrando sem conta. Crie uma para não perder o que salvou." : user.email} />

      <div className="rise mt-6 flex flex-col items-start gap-4 rounded-3xl bg-sf2 p-5 sm:flex-row sm:flex-wrap sm:items-center" style={{ "--d": 3 } as React.CSSProperties}>
        <span aria-hidden className="grid size-14 flex-none place-items-center rounded-full bg-ac text-2xl font-bold text-white">{(name ?? "P").charAt(0)}</span>
        <div className="min-w-0 w-full flex-1 sm:w-auto">
          <p className="truncate text-lg font-semibold">{user.is_anonymous ? "Visitante" : user.email}</p>
          <p className="text-sm text-mu">{user.is_anonymous ? "Seus salvos ficam só neste aparelho." : "Seus salvos e gostos acompanham você em qualquer aparelho."}</p>
        </div>
        <Link href="/sources" className={pill}>Gerenciar fontes</Link>
        {!user.is_anonymous && <SignOutButton />}
        {user.is_anonymous && <div className="w-full"><UpgradeForm /></div>}
      </div>

      <ClientTabs param="aba" def="perfil" initial={aba} label="Seções da conta" className="mt-8" tabs={TABS.map(([key, label]) => ({ key, label }))} panels={{
        perfil: <div className="mt-8 grid min-w-0 gap-14">
          <section id="interesses" aria-labelledby="perfil" className="scroll-mt-8">
            <h2 id="perfil" className="text-2xl font-bold tracking-tight md:text-3xl">Seu perfil de interesses</h2>
            <p className="mt-2 max-w-xl text-mu">
              {prefs.answers
                ? <>{prefs.answers.interests.map((k) => INTERESTS.find((i) => i.key === k)?.label).filter(Boolean).join(", ") || "Sem áreas escolhidas"} · {LANGS.find((l) => l.key === prefs.answers!.lang)?.label.toLowerCase()} · {VOLUMES.find((v) => v.key === prefs.answers!.volume)?.label.toLowerCase()}</>
                : "Você ainda não respondeu a pesquisa de preferências. Leva um minuto e deixa o Pulse bem mais a sua cara."}
            </p>
            <div className="mt-4">
              <Link href="/welcome?refazer=1" className={`${pill}`}>{prefs.answers ? "Refazer a pesquisa" : "Fazer a pesquisa"}</Link>
              <p className="mt-2 max-w-xl text-xs text-mu">Refazer troca a sua seleção de fontes e os seus assuntos pelos novos. As fontes que você adicionou à mão ficam.</p>
            </div>

            <div className="mt-10" aria-labelledby="assuntos">
              <h3 id="assuntos" className="text-xl font-bold tracking-tight">Assuntos</h3>
              <p className="mb-4 mt-1 max-w-xl text-mu">Diga o que você quer ver mais ou menos. O Pulse procura o assunto no título, no resumo e na fonte. &quot;Nunca mostrar&quot; esconde o item de vez. Um assistente conectado por MCP também pode mexer aqui.</p>
              <TopicForm />
              {topics.length > 0 && (
                <ul className="stagger mt-4 grid gap-2">
                  {topics.map((t) => (
                    <li key={t.topic} className={row}>
                      <p className="min-w-0 flex-1 truncate font-semibold">{t.topic}</p>
                      <span className="tag k-news flex-none" style={{ "--k": t.weight > 0 ? "var(--k-community)" : "var(--k-video)" } as React.CSSProperties}>{WEIGHT_LABEL[t.weight]}</span>
                      <form action={removeTopic.bind(null, t.topic)}><button aria-label={`Remover o assunto ${t.topic}`} className={quiet}>Remover</button></form>
                    </li>
                  ))}
                </ul>
              )}
            </div>

          </section>
        </div>,
        aprendeu: <div className="mt-8 grid min-w-0 gap-14"><section aria-labelledby="aprendeu-t">
            <div aria-labelledby="aprendeu">
              <h2 id="aprendeu-t" className="text-2xl font-bold tracking-tight md:text-3xl">O que o Pulse aprendeu</h2>
              <p className="mb-4 mt-1 max-w-xl text-mu">Além do que você escolheu, o Pulse observa o que você abre, assiste, curte e salva nos últimos 60 dias e sobe conteúdo parecido, de outras fontes também. Reserva cerca de 15% da frente para coisas fora do seu perfil, evita repetir a mesma fonte e ajusta aos poucos o peso de recência, de fonte e de duração. Nada some por causa disso: só muda a ordem.</p>
              {profile.signals === 0 ? (
                <p className="rounded-2xl border border-dashed border-ln p-5 text-sm text-mu">Ainda não aprendeu nada. Assista, ouça ou curta alguns itens e isto passa a aparecer aqui.</p>
              ) : (
                <dl className="grid max-w-xl gap-3 text-sm">
                  <div>
                    <dt className="text-mu">Fontes que você mais acompanha</dt>
                    <dd className="mt-1 font-semibold">{[...profile.sources.values()].filter((x) => x.weight > 0).sort((a, b) => b.weight - a.weight).slice(0, 5).map((x) => x.title).join(", ") || "Nenhuma ainda"}</dd>
                  </div>
                  <div>
                    <dt className="text-mu">Áreas</dt>
                    <dd className="mt-1 font-semibold">{[...profile.categories.entries()].filter(([, w]) => w > 0).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([c]) => c).join(", ") || "Nenhuma ainda"}</dd>
                  </div>
                </dl>
              )}
              <form action={clearLearned} className="mt-4">
                <button className={pill}>Limpar o que o Pulse aprendeu</button>
                <p className="mt-2 max-w-xl text-xs text-mu">Apaga o seu histórico de itens abertos, o progresso de vídeos e podcasts e os pesos aprendidos (o &quot;Continue de onde parou&quot; e o Histórico da Biblioteca também zeram). Não apaga curtidas, &quot;não quero ver&quot; nem itens salvos, que continuam influenciando; para tirar esses, remova a avaliação ou o salvo de cada item.</p>
              </form>
            </div>
          </section></div>,
        conectar: <div className="mt-8 grid min-w-0 gap-14">
          <Section id="telegram" title="Briefing no Telegram" sub="Receba o resumo do dia toda manhã e avalie ou salve sem sair da conversa.">
            {!bot ? (
              <p className="rounded-2xl border border-dashed border-ln p-5 text-sm text-mu">Indisponível: o bot do Telegram não está configurado neste servidor.</p>
            ) : linked ? (
              <div className="flex flex-wrap gap-2">
                <form action={setTelegramDaily.bind(null, !link!.daily)}><button className={pill}>{link!.daily ? "Pausar envio diário" : "Retomar envio diário"}</button></form>
                <form action={unlinkTelegram}><button className={pill}>Desconectar</button></form>
              </div>
            ) : link?.link_code ? (
              <a href={`https://t.me/${bot}?start=${link.link_code}`} target="_blank" rel="noopener noreferrer" className="btn-primary">Abrir no Telegram e confirmar</a>
            ) : (
              <form action={startTelegramLink}><button className="btn-primary">Conectar Telegram</button></form>
            )}
          </Section>

          <Section id="mcp" title="Converse com o Pulse" sub="Opcional. Conecte o Claude ou outro assistente e peça coisas como “mais futebol, menos política” ou “o que saiu hoje sobre IA”. No Claude, basta colar o endereço abaixo como conector: você entra na sua conta e autoriza, sem copiar código.">
            <p className="mb-4 break-all rounded-2xl bg-sf2 px-4 py-3 font-mono text-sm">{origin}/api/mcp</p>
            <TokenForm serverUrl={`${origin}/api/mcp`} />
            {(tokens ?? []).length > 0 && (
              <ul className="mt-4 grid gap-2">
                {tokens!.map((t) => (
                  <li key={t.id as string} className={row}>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{t.name as string}</p>
                      <p className="text-xs text-mu">{t.scope === "write" ? "ler e alterar preferências" : "só leitura"} · {t.last_used_at ? `usado em ${new Date(t.last_used_at as string).toLocaleDateString("pt-BR")}` : "nunca usado"}</p>
                    </div>
                    <form action={revokeApiToken.bind(null, t.id as string)}><button className={quiet}>Revogar</button></form>
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <section id="apps" aria-labelledby="apps-conectados" className="scroll-mt-8">
            <h2 id="apps-conectados" className="text-2xl font-bold tracking-tight md:text-3xl">Apps conectados</h2>
            <p className="mt-2 max-w-xl text-mu">Aplicativos que você autorizou por login. Revogar corta o acesso na hora.</p>
            <div className="mt-5">
              {(apps ?? []).length === 0 ? (
                <p className="rounded-2xl border border-dashed border-ln p-5 text-sm text-mu">Nenhum app conectado.</p>
              ) : (
                <ul className="grid gap-2">
                  {apps!.map((a) => {
                    const cname = clientName.get(a.client_id as string) ?? "Aplicativo";
                    return (
                      <li key={a.id as string} className={row}>
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-semibold">{cname}</p>
                          <p className="text-xs text-mu">{a.scope === "write" ? "ler e alterar preferências" : "só leitura"} · conectado em {new Date(a.created_at as string).toLocaleDateString("pt-BR")}</p>
                        </div>
                        <form action={revokeOAuthApp.bind(null, a.id as string)}><button aria-label={`Revogar acesso de ${cname}`} className={quiet}>Revogar</button></form>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </section>
        </div>,
      }} />
    </main>
  );
}
