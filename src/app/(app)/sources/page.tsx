import { RefreshButton } from "@/components/refresh-button";
import { AddSourceForm } from "@/components/add-source-form";
import { PageHeader } from "@/components/page-header";
import { SourceManager } from "@/components/source-manager";
import { getSources } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";

// "Atualizar agora" busca as fontes na hora e pode levar alguns segundos.
export const maxDuration = 60;

export default async function SourcesPage() {
  const db = await createClient();
  const { data } = await db.auth.getUser();
  const sources = await getSources(db, data.user!.id);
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
      <section className="mt-8 rounded-3xl bg-sf2 p-5 md:p-7" aria-labelledby="nova">
        <h2 id="nova" className="mb-1 text-xl font-bold tracking-tight md:text-2xl">Tem uma fonte que não está aqui?</h2>
        <p className="mb-4 text-mu">Cole o endereço e ela entra na hora, já com o primeiro conteúdo.</p>
        <AddSourceForm />
      </section>
      <SourceManager sources={sources} />
    </main>
  );
}
