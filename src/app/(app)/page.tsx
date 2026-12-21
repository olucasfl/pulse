import Link from "next/link";
import { redirect } from "next/navigation";
import { Billboard } from "@/components/billboard";
import { ItemCard } from "@/components/item-card";
import { RefreshButton } from "@/components/refresh-button";
import { RowSection } from "@/components/row-section";
import { Suggestions } from "@/components/suggestions";
import { getBriefing, getSuggestions, loadPrefs } from "@/lib/data";
import { firstName } from "@/lib/name";
import { createClient } from "@/lib/supabase/server";

function greeting() {
  const h = (new Date().getUTCHours() + 21) % 24; // horário de Brasília
  return h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite";
}

const W = "w-[17rem] md:w-[20rem]";

// A busca automática do primeiro acesso (quando o Início abre sem itens) roda dentro desta página.
export const maxDuration = 60;

export default async function HomePage({ searchParams }: PageProps<"/">) {
  const db = await createClient();
  const { data } = await db.auth.getUser();
  // Primeira vez: a pesquisa de preferências vem antes de qualquer coisa. (onboarded === null: banco sem a migração 0007.)
  if ((await loadPrefs(db, data.user!.id)).onboarded === false) redirect("/welcome");
  const [{ briefing, feed }, suggestions] = await Promise.all([getBriefing(db, data.user!.id), getSuggestions(db, data.user!.id, 3)]);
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
  const [hero, ...restBriefing] = briefing;
  const used = new Set(briefing.map((b) => b.id));
  const resume = feed.filter((f) => f.progressPct > 0 && f.progressPct < 100);
  const by = (kind: "video" | "podcast" | "news" | "community") => feed.filter((f) => f.kind === kind && !used.has(f.id)).slice(0, 10);

  return (
    <main className="mx-auto max-w-7xl">
      {fresh && (
        <p role="status" className="rise mt-4 rounded-2xl border border-ln bg-sf px-5 py-3 text-sm text-mu">
          <b className="text-tx">Seu Pulse está pronto{name ? `, ${name}` : ""}.</b> Escolhi as fontes pelas suas respostas. Se algo não combinar, ajuste em <Link href="/sources" className="underline underline-offset-4">Fontes</Link> ou em <Link href="/account" className="underline underline-offset-4">Conta</Link>.
        </p>
      )}
      {hero && <Billboard item={hero} greeting={hello.replace(/\.$/, "")} count={briefing.length} />}
      {restBriefing.length > 0 && (
        <section className="mt-14 md:mt-20" aria-labelledby="briefing-t">
          <h2 id="briefing-t" className="text-2xl font-bold tracking-tight md:text-4xl">Seu briefing de hoje</h2>
          <p className="mt-1 text-mu">O que mais combina com você agora, em ordem.</p>
          <ol className="mt-6 grid gap-x-5 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
            {restBriefing.map((i, n) => (
              <li key={i.id} className="min-w-0">
                <span aria-hidden className="mb-2 block font-mono text-xs font-semibold tracking-widest text-mu">{String(n + 2).padStart(2, "0")}</span>
                <ItemCard item={i} />
              </li>
            ))}
          </ol>
        </section>
      )}
      <Suggestions compact items={suggestionViews} />
      {resume.length > 0 && (
        <RowSection title="Continue de onde parou" sub="Você parou no meio destes." href="/library">
          {resume.map((i) => <ItemCard key={i.id} item={i} className={W} />)}
        </RowSection>
      )}
      {([
        ["community", "O que estão falando", "Assuntos do momento que muita gente comenta, mesmo sem virar notícia de portal."],
        ["video", "Para assistir agora", "Vídeos novos dos canais que você acompanha."],
        ["podcast", "Para ouvir", "Episódios para o trânsito, a academia ou a louça."],
        ["news", "Para ler com calma", "Notícias das fontes que você escolheu."],
      ] as const).map(([kind, title, sub]) => {
        const items = by(kind);
        return items.length ? (
          <RowSection key={kind} title={title} sub={sub} href={kind === "community" ? "/comunidade" : kind === "news" ? "/noticias" : `/assistir?type=${kind}`}>
            {items.map((i) => <ItemCard key={i.id} item={i} className={W} />)}
          </RowSection>
        ) : null;
      })}
    </main>
  );
}
