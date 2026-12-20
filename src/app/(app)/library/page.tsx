import Link from "next/link";
import { OfflinePack } from "@/components/offline-pack";
import { ItemCard } from "@/components/item-card";
import { getLibrary } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import type { FeedEntry } from "@/lib/types";

function Section({ title, items, empty }: { title: string; items: FeedEntry[]; empty: string }) {
  return (
    <section className="mt-8">
      <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
      {items.length === 0 ? <p className="mt-2 text-sm text-mu">{empty}</p> : (
        <div className="mt-3 grid gap-x-4 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((i) => <ItemCard key={i.id} item={i} />)}
        </div>
      )}
    </section>
  );
}

export default async function LibraryPage() {
  const db = await createClient();
  const { data } = await db.auth.getUser();
  const { saved, history } = await getLibrary(db, data.user!.id);
  const resume = history.filter((h) => h.progressPct > 0 && h.progressPct < 100);

  return (
    <main className="mx-auto max-w-6xl">
      <div className="flex items-center justify-between pt-6">
        <h1 className="text-3xl font-bold tracking-tight">Biblioteca</h1>
        <Link href="/tracks" className="text-sm text-mu underline">Trilhas</Link>
      </div>
      <OfflinePack items={saved} />
      {resume.length > 0 && <Section title="Continuar" items={resume} empty="" />}
      <Section title="Salvos" items={saved} empty="Nada salvo ainda. Use o marcador em qualquer item." />
      <Section title="Histórico" items={history} empty="O que você abrir aparece aqui, para ver de novo." />
    </main>
  );
}
