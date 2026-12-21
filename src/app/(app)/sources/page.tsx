import { RefreshButton } from "@/components/refresh-button";
import { AddSourceForm } from "@/components/add-source-form";
import { PageHeader } from "@/components/page-header";
import { SourcesTabs } from "@/components/sources-tabs";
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
    <main className="mx-auto max-w-6xl pt-2">
      <PageHeader
        kicker={`${active} ${active === 1 ? "fonte ativa" : "fontes ativas"}`}
        title="De onde vem o seu Pulse"
        sub="Ligue o que você quer acompanhar: notícias, vídeos, podcasts e o que as pessoas estão comentando. Tudo é público, você não conecta conta nenhuma."
      >
        <RefreshButton />
      </PageHeader>
      <SourcesTabs
        sources={sources}
        suggestionCount={suggestions.length}
        suggestions={<Suggestions items={suggestions.map((x) => ({ id: x.source.id, title: x.source.title, kind: x.source.kind, category: x.source.category, lang: x.source.lang, reason: x.reason }))} />}
        add={<AddSourceForm />}
      />
    </main>
  );
}
