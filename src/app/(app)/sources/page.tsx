import { RefreshButton } from "@/components/refresh-button";
import { AddSourceForm } from "@/components/add-source-form";
import { SourceManager } from "@/components/source-manager";
import { getSources } from "@/lib/data";
import { isLocalMode } from "@/lib/local/mode";
import { createClient } from "@/lib/supabase/server";

export default async function SourcesPage() {
  const db = await createClient();
  const { data } = await db.auth.getUser();
  const sources = await getSources(db, data.user!.id);

  return (
    <main className="mx-auto max-w-3xl">
      <h1 className="pt-6 text-3xl font-bold tracking-tight">Fontes</h1>
      <p className="mt-1 text-mu">
        De onde vêm suas notícias, vídeos, podcasts e o que as pessoas estão falando. Tudo público; você não precisa conectar nenhuma conta.
      </p>
      {isLocalMode() && <div className="mt-4"><RefreshButton /></div>}
      <section className="mt-6 rounded-xl border border-ln bg-sf p-4">
        <h2 className="mb-3 font-semibold">Adicionar uma fonte</h2>
        <AddSourceForm />
      </section>
      <SourceManager sources={sources} />
    </main>
  );
}
