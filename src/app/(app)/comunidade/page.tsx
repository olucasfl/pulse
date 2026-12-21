import { after } from "next/server";
import { FeedView } from "@/components/feed-view";
import { ItemCard } from "@/components/item-card";
import { getTrending, trendingSourceIds } from "@/lib/data";
import { ingestIds } from "@/lib/ingest/run";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export const maxDuration = 60;

export default async function CommunityPage({ searchParams }: PageProps<"/comunidade">) {
  const sp = await searchParams;
  const db = await createClient();
  const trending = await getTrending(db);

  // Atualiza as fontes "Em alta" depois de responder (no máximo a cada 30 min por fonte), para o bloco nunca ficar velho.
  after(async () => {
    try {
      const admin = createAdminClient();
      await ingestIds(admin, await trendingSourceIds(admin), { budgetMs: 25_000, cooldownMs: 30 * 60_000 });
    } catch { /* o bloco só fica como está */ }
  });

  const block = trending.length > 0 && (
    <section aria-labelledby="em-alta" className="mt-8">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="em-alta" className="text-2xl font-bold tracking-tight">Em alta agora</h2>
        <p className="text-sm text-mu">Para todo mundo, mesmo fora do seu nicho</p>
      </div>
      <div className="-mx-4 mt-4 flex snap-x gap-5 overflow-x-auto px-4 pb-3 md:mx-0 md:grid md:grid-cols-3 md:overflow-visible md:px-0">
        {trending.map((i) => <ItemCard key={i.id} item={i} className="w-[78%] shrink-0 snap-start sm:w-[45%] md:w-auto" />)}
      </div>
    </section>
  );

  return (
    <FeedView base="/comunidade" tabs={[{ key: "community", label: "Comunidade" }]} kinds={["community"]} type="community" lang={typeof sp.lang === "string" ? sp.lang : "all"}
      title="O que o pessoal está falando" sub="Assuntos do momento que muita gente comenta, mesmo sem virar notícia de portal: Google Em alta, Wikipédia, Bluesky, Mastodon, Reddit e fóruns. Não é jornalismo, é o que está rolando nas conversas."
      before={block || null} hideIds={new Set(trending.map((i) => i.id))}
      kicker={(n) => `${n} ${n === 1 ? "conversa" : "conversas"} nos últimos dias`} empty="Nenhuma conversa com esse filtro. Ligue fontes de comunidade (Google Em alta, Reddit, Mastodon)." />
  );
}
