import { RefreshButton } from "@/components/refresh-button";
import { AddSourceForm } from "@/components/add-source-form";
import { setSubscribed } from "@/lib/actions";
import { getSources } from "@/lib/data";
import { isLocalMode } from "@/lib/local/mode";
import { createClient } from "@/lib/supabase/server";

const KIND = { news: "Notícias", video: "YouTube", podcast: "Podcast" } as const;

export default async function SourcesPage() {
  const db = await createClient();
  const { data } = await db.auth.getUser();
  const sources = await getSources(db, data.user!.id);

  return (
    <main className="mx-auto max-w-3xl">
      <h1 className="pt-6 text-3xl font-bold tracking-tight">Fontes</h1>
      <p className="mt-1 text-mu">De onde vêm seus vídeos, podcasts e notícias. Tudo público; você não precisa conectar nenhuma conta.</p>
      {isLocalMode() && <div className="mt-4"><RefreshButton /></div>}
      <section className="mt-6 rounded-2xl border border-ln bg-sf p-4">
        <AddSourceForm />
      </section>
      <ul className="mt-6 divide-y divide-ln rounded-2xl border border-ln bg-sf">
        {sources.map((s) => (
          <li key={s.id as string} className="flex items-center gap-3 p-4">
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{s.title as string}</p>
              <p className="text-xs text-mu">
                {KIND[s.kind as keyof typeof KIND]}{s.category ? ` · ${s.category}` : ""}
                {s.last_error ? <span className="text-amber-300"> · falhou na última coleta</span> : null}
              </p>
            </div>
            <form action={setSubscribed.bind(null, s.id as string, !s.subscribed)}>
              <button role="switch" aria-checked={s.subscribed as boolean} aria-label={`${s.title}`}
                className={`relative h-7 w-12 rounded-full border border-ln ${s.subscribed ? "bg-ac" : "bg-sf2"}`}>
                <i className={`absolute left-0.5 top-0.5 size-5 rounded-full bg-white transition-transform ${s.subscribed ? "translate-x-5" : "bg-mu"}`} />
              </button>
            </form>
          </li>
        ))}
      </ul>
    </main>
  );
}
