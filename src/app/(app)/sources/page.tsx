import { RefreshButton } from "@/components/refresh-button";
import { AddSourceForm } from "@/components/add-source-form";
import { PageHeader } from "@/components/page-header";
import { SourceManager } from "@/components/source-manager";
import { Suggestions } from "@/components/suggestions";
import { getSources, getSuggestions } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";

// "Atualizar agora" busca as fontes na hora e pode levar alguns segundos.
export const maxDuration = 60;

export default async function SourcesPage() {
  const db = await createClient();
  const { data } = await db.auth.getUser();
  const [sources, suggestions] = await Promise.all([getSources(db, data.user!.id), getSuggestions(db, data.user!.id)]);
  const active = sources.filter((s) => s.subscribed).length;

  return (
    <main className="mx-auto max-w-4xl">
      <PageHeader
        kicker={`${active} ${active === 1 ? "fonte ativa" : "fontes ativas"}`}
        title="De onde vem o seu Pulse"
        sub="Ligue o que você quer acompanhar: notícias, vídeos, podcasts e o que as pessoas estão comentando. Tudo é público, você não conecta conta nenhuma."
      >
        <RefreshButton />
      </PageHeader>
      <Suggestions items={suggestions.map((x) => ({ id: x.source.id, title: x.source.title, kind: x.source.kind, category: x.source.category, lang: x.source.lang, reason: x.reason }))} />
      <section className="mt-8 rounded-3xl bg-sf2 p-5 md:p-7" aria-labelledby="nova">
        <h2 id="nova" className="mb-1 text-xl font-bold tracking-tight md:text-2xl">Tem uma fonte que não está aqui?</h2>
        <p className="mb-4 text-mu">Cole o endereço e ela entra na hora, já com o primeiro conteúdo.</p>
        <AddSourceForm />
      </section>
      <SourceManager sources={sources} />
    </main>
  );
}
