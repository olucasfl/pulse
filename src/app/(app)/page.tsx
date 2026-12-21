import Link from "next/link";
import { redirect } from "next/navigation";
import { Billboard } from "@/components/billboard";
import { Compact, Tile } from "@/components/cards";
import { ShelfSection } from "@/components/section";
import { RefreshButton } from "@/components/refresh-button";
import { Suggestions } from "@/components/suggestions";
import { getBriefing, getQueue, getSuggestions, loadPrefs } from "@/lib/data";
import { firstName } from "@/lib/name";
import { createClient } from "@/lib/supabase/server";

function greeting() {
  const h = (new Date().getUTCHours() + 21) % 24; // horário de Brasília
  return h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite";
}

// A busca automática do primeiro acesso (quando o Início abre sem itens) roda dentro desta página.
export const maxDuration = 60;

export default async function HomePage({ searchParams }: PageProps<"/">) {
  const db = await createClient();
  const { data } = await db.auth.getUser();
  // Primeira vez: a pesquisa de preferências vem antes de qualquer coisa. (onboarded === null: banco sem a migração 0007.)
  if ((await loadPrefs(db, data.user!.id)).onboarded === false) redirect("/welcome");
  const [{ briefing, feed }, suggestions, later] = await Promise.all([getBriefing(db, data.user!.id), getSuggestions(db, data.user!.id, 3), getQueue(db, data.user!.id)]);
  const name = firstName(data.user!);
  const hello = name ? `${greeting()}, ${name}.` : `${greeting()}.`;
  const fresh = (await searchParams).novo === "1";

  if (feed.length === 0) {
    return (
      <main className="mx-auto grid max-w-xl justify-items-center gap-5 pt-24 text-center md:pt-32">
        <h1 className="rise text-5xl font-bold tracking-tight md:text-6xl">{hello}</h1>
        <p className="rise text-lg text-mu" style={{ "--d": 1 } as React.CSSProperties}>Estou buscando o seu primeiro conteúdo nas fontes que você escolheu. Leva só alguns segundos.</p>
        <div className="rise" style={{ "--d": 2 } as React.CSSProperties}><RefreshButton auto className="btn-primary" /></div>
        <Link href="/sources" className="rise link-arrow text-sm font-semibold" style={{ "--d": 3 } as React.CSSProperties}>Ajustar minhas fontes</Link>
      </main>
    );
  }

  const suggestionViews = suggestions.map((x) => ({ id: x.source.id, title: x.source.title, kind: x.source.kind, category: x.source.category, lang: x.source.lang, reason: x.reason }));
  const slides = briefing.slice(0, 5); // o herói gira por estes
  const used = new Set(briefing.map((b) => b.id));
  // A lateral mostra o que sobrou do briefing e completa com o melhor do resto do feed.
  const restBriefing = [...briefing.slice(5), ...feed.filter((f) => !used.has(f.id))].slice(0, 5);
  const resume = feed.filter((f) => f.progressPct > 0 && f.progressPct < 100);
  const by = (kind: "video" | "podcast" | "news" | "community") => feed.filter((f) => f.kind === kind && !used.has(f.id)).slice(0, 10);

  const W = "w-[15.5rem] md:w-[19rem]";
  return (
    <main className="mx-auto max-w-[90rem] pt-2">
      {fresh && (
        <p role="status" className="rise mt-4 rounded-2xl border border-ln bg-sf px-5 py-3 text-sm text-mu">
          <b className="text-tx">Seu Pulse está pronto{name ? `, ${name}` : ""}.</b> Escolhi as fontes pelas suas respostas. Se algo não combinar, ajuste em <Link href="/sources" className="underline underline-offset-4">Fontes</Link> ou em <Link href="/account" className="underline underline-offset-4">Conta</Link>.
        </p>
      )}
      <div className="mt-3 grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        {slides.length > 0 && <Billboard items={slides} greeting={hello.replace(/\.$/, "")} />}
        {restBriefing.length > 0 && (
          <aside aria-labelledby="briefing-t" className="surface flex flex-col p-5">
            <h2 id="briefing-t" className="sect-title !text-xl">Mais para você hoje</h2>
            <p className="sect-sub">Mais do que combina com você agora.</p>
            <ol className="mt-4 grid gap-1 divide-y divide-ln">
              {restBriefing.map((i) => (
                <li key={i.id} className="pt-1 first:pt-0"><Compact item={i} /></li>
              ))}
            </ol>
          </aside>
        )}
      </div>
      {later.length > 0 && (
        <ShelfSection title="Ver depois" sub="O que você deixou para ver logo. Sai da fila quando termina." href="/library">
          {later.map((i) => <Tile key={i.id} item={i} className={W} />)}
        </ShelfSection>
      )}
      {resume.length > 0 && (
        <ShelfSection title="Continue de onde parou" sub="Você parou no meio destes." href="/library">
          {resume.map((i) => <Tile key={i.id} item={i} className={W} />)}
        </ShelfSection>
      )}
      <Suggestions compact items={suggestionViews} />
      {([
        ["community", "Em alta agora", "O que muita gente comenta neste momento, mesmo sem virar notícia de portal.", "/comunidade"],
        ["video", "Para assistir agora", "Vídeos novos dos canais que você acompanha e do que você tem visto.", "/assistir?type=video"],
        ["podcast", "Para ouvir", "Episódios para o trânsito, a academia ou a louça.", "/assistir?type=podcast"],
        ["news", "Para ler com calma", "Notícias das fontes que você escolheu.", "/noticias"],
      ] as const).map(([kind, title, sub, href]) => {
        const items = by(kind);
        return items.length ? (
          <ShelfSection key={kind} title={title} sub={sub} href={href}>
            {items.map((i) => <Tile key={i.id} item={i} className={W} actions={kind !== "community"} />)}
          </ShelfSection>
        ) : null;
      })}
    </main>
  );
}
