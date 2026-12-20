import { addToTrack, createTrack, deleteTrack, removeEntry, setEntryDone } from "@/lib/actions";
import { getLibrary } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";

interface Entry {
  id: string;
  done: boolean;
  position: number;
  items: { id: string; title: string; kind: string; url: string } | null;
}
interface Track {
  id: string;
  title: string;
  track_entries: Entry[];
}

export default async function TracksPage() {
  const db = await createClient();
  const { data: auth } = await db.auth.getUser();
  const { data } = await db
    .from("tracks")
    .select("id, title, track_entries(id, done, position, items(id, title, kind, url))")
    .order("created_at", { ascending: false })
    .overrideTypes<Track[], { merge: false }>();
  const tracks = data ?? [];
  const { saved } = await getLibrary(db, auth.user!.id);

  return (
    <main className="mx-auto max-w-3xl">
      <h1 className="pt-6 text-3xl font-bold tracking-tight">Trilhas</h1>
      <p className="mt-1 text-mu">Monte uma sequência de vídeos, podcasts e leituras para estudar um assunto, com o progresso de cada uma. Os itens vêm dos seus salvos.</p>

      <form action={createTrack} className="mt-6 flex gap-2">
        <input name="title" required maxLength={120} placeholder="Nome da trilha, ex.: História da Igreja" className="min-h-11 min-w-0 flex-1 rounded-xl border border-ln bg-sf px-4 placeholder:text-mu" />
        <button className="min-h-11 rounded-full bg-tx px-5 font-semibold text-bg">Criar</button>
      </form>

      {tracks.length === 0 && <p className="mt-8 text-sm text-mu">Nenhuma trilha ainda.</p>}
      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-5">
        {tracks.map((t) => {
          const entries = [...t.track_entries].sort((a, b) => a.position - b.position);
          const done = entries.filter((e) => e.done).length;
          const pct = entries.length ? Math.round((done / entries.length) * 100) : 0;
          const inTrack = new Set(entries.map((e) => e.items?.id));
          const options = saved.filter((s) => !inTrack.has(s.id));
          return (
            <section key={t.id} className="rounded-2xl border border-ln bg-sf p-4">
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  <h2 className="text-lg font-semibold">{t.title}</h2>
                  <p className="font-mono text-[11px] uppercase tracking-wider text-mu">{done} de {entries.length} concluídos</p>
                </div>
                <form action={deleteTrack.bind(null, t.id)}>
                  <button aria-label={`Excluir trilha ${t.title}`} className="min-h-11 rounded-xl px-3 text-sm text-mu hover:bg-sf2">Excluir</button>
                </form>
              </div>
              <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-ln"><div className="h-full bg-gradient-to-r from-ac to-ac2" style={{ width: `${pct}%` }} /></div>
              <ol className="mt-3 divide-y divide-ln">
                {entries.map((e, n) => (
                  <li key={e.id} className="flex items-center gap-3 py-2">
                    <span className="w-6 font-mono text-xs text-mu">{n + 1}</span>
                    <a href={e.items?.url} target="_blank" rel="noopener noreferrer" className={`min-w-0 flex-1 truncate ${e.done ? "text-mu line-through" : ""}`}>{e.items?.title}</a>
                    <form action={setEntryDone.bind(null, e.id, !e.done)}>
                      <button aria-pressed={e.done} className={`min-h-10 rounded-full border px-3 text-xs ${e.done ? "border-ac2 text-ac2" : "border-ln text-mu hover:bg-sf2"}`}>{e.done ? "Feito" : "Marcar feito"}</button>
                    </form>
                    <form action={removeEntry.bind(null, e.id)}>
                      <button aria-label="Tirar da trilha" className="grid size-10 place-items-center rounded-xl text-mu hover:bg-sf2">×</button>
                    </form>
                  </li>
                ))}
              </ol>
              {options.length > 0 ? (
                <form action={addToTrack.bind(null, t.id)} className="mt-3 flex gap-2">
                  <select name="item" aria-label="Item salvo para adicionar" className="min-h-11 min-w-0 flex-1 rounded-xl border border-ln bg-bg2 px-3">
                    {options.map((o) => <option key={o.id} value={o.id}>{o.title}</option>)}
                  </select>
                  <button className="min-h-11 shrink-0 rounded-full border border-ln px-4 font-semibold hover:bg-sf2">Adicionar</button>
                </form>
              ) : (
                <p className="mt-3 text-xs text-mu">Salve itens no Feed para poder adicioná-los aqui.</p>
              )}
            </section>
          );
        })}
      </div>
    </main>
  );
}
