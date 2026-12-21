import Link from "next/link";
import { after } from "next/server";
import { CommunityCard } from "@/components/community-card";
import { LiveRefresh } from "@/components/live-refresh";
import { PageHeader } from "@/components/page-header";
import { getCommunity, trendingSourceIds, type CommunityLang, type CommunityOrder } from "@/lib/data";
import { ingestIds } from "@/lib/ingest/run";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export const maxDuration = 60;

const LANGS: { key: CommunityLang; label: string }[] = [
  { key: "pt", label: "Português" },
  { key: "en", label: "Inglês" },
  { key: "all", label: "Todos" },
];
const ORDERS: { key: CommunityOrder; label: string }[] = [
  { key: "comentados", label: "Mais comentados" },
  { key: "recentes", label: "Mais recentes" },
];

export default async function CommunityPage({ searchParams }: PageProps<"/comunidade">) {
  const sp = await searchParams;
  const lang: CommunityLang = sp.lang === "en" || sp.lang === "all" ? sp.lang : "pt";
  const order: CommunityOrder = sp.ordem === "recentes" ? "recentes" : "comentados";

  const db = await createClient();
  const { data } = await db.auth.getUser();
  const { top, list, hasScores } = await getCommunity(db, data.user!.id, { lang, order });

  // Atualiza as fontes "Em alta" depois de responder (no máximo a cada 10 min por fonte), para o ranking nunca ficar velho.
  after(async () => {
    try {
      const admin = createAdminClient();
      await ingestIds(admin, await trendingSourceIds(admin), { budgetMs: 25_000, cooldownMs: 10 * 60_000 });
    } catch { /* o ranking só fica como está */ }
  });

  const href = (l: CommunityLang, o: CommunityOrder) => {
    const q = new URLSearchParams();
    if (l !== "pt") q.set("lang", l);
    if (o !== "comentados") q.set("ordem", o);
    const s = q.toString();
    return s ? `/comunidade?${s}` : "/comunidade";
  };

  return (
    <main className="mx-auto max-w-6xl">
      <PageHeader
        kicker={`${top.length + list.length} conversas nas últimas horas e dias`}
        title="O que o pessoal está falando"
        sub="Assuntos do momento que muita gente comenta, mesmo sem virar notícia de portal. Não é jornalismo: é o que está rolando nas conversas."
      />
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <LiveRefresh />
        <nav aria-label="Filtrar por idioma" className="flex gap-2 overflow-x-auto pb-1">
          {LANGS.map((x) => <Link key={x.key} href={href(x.key, order)} className="chip" aria-current={lang === x.key}>{x.label}</Link>)}
        </nav>
      </div>

      <section aria-labelledby="top10" className="mt-8">
        <h2 id="top10" className="text-2xl font-bold tracking-tight md:text-3xl">Mais comentados agora</h2>
        <p className="mt-1 max-w-3xl text-sm text-mu">
          Cada fonte mede de um jeito: buscas no Google, leituras na Wikipédia, posts no Bluesky e no Mastodon, comentários no Hacker News.
          Por isso a ordem compara cada assunto com os outros da própria fonte, e não os números entre fontes diferentes.
        </p>
        {top.length > 0 ? (
          <ol className="mt-5 grid gap-4 md:grid-cols-2">
            {top.map((i, n) => <li key={i.id} className="[&>article]:h-full"><CommunityCard item={i} rank={n + 1} delay={n} /></li>)}
          </ol>
        ) : (
          <p className="mt-5 rounded-3xl border border-dashed border-ln p-8 text-center text-mu">
            {hasScores ? "Nada com esse idioma no ranking agora. Tente Inglês ou Todos." : "O ranking aparece assim que as fontes Em alta forem coletadas. Recarregue em alguns instantes."}
          </p>
        )}
      </section>

      <section aria-labelledby="conversas" className="mt-12">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 id="conversas" className="text-2xl font-bold tracking-tight md:text-3xl">Conversas das suas fontes</h2>
          <nav aria-label="Ordenar" className="flex gap-2 overflow-x-auto pb-1">
            {ORDERS.map((x) => <Link key={x.key} href={href(lang, x.key)} className="chip" aria-current={order === x.key}>{x.label}</Link>)}
          </nav>
        </div>
        {list.length > 0 ? (
          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {list.map((i, n) => <CommunityCard key={i.id} item={i} delay={Math.min(n, 8)} />)}
          </div>
        ) : (
          <p className="mt-5 rounded-3xl border border-dashed border-ln p-8 text-center text-mu">
            Nenhuma conversa com esse filtro. <Link href="/sources" className="font-semibold text-tx underline underline-offset-4">Ajustar minhas fontes</Link>.
          </p>
        )}
      </section>
    </main>
  );
}
