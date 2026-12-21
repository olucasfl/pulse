import Link from "next/link";
import { OfflinePack } from "@/components/offline-pack";
import { ItemCard } from "@/components/item-card";
import { PageHeader } from "@/components/page-header";
import { getLibrary } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import type { FeedEntry } from "@/lib/types";

function Section({ title, items, empty }: { title: string; items: FeedEntry[]; empty: string }) {
  return (
    <section className="mt-14">
      <h2 className="text-2xl font-bold tracking-tight md:text-3xl">{title}</h2>
      {items.length === 0 ? <p className="mt-3 rounded-3xl border border-dashed border-ln p-8 text-mu">{empty}</p> : (
        <div className="mt-5 grid gap-x-5 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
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
      <PageHeader kicker="Sua biblioteca" title="O que você guardou" sub="Seus salvos e o que você já abriu, num lugar só. Dá para deixar tudo pronto para ver sem internet.">
        <Link href="/tracks" className="btn-ghost">Montar uma trilha de estudo</Link>
      </PageHeader>
      <OfflinePack items={saved} />
      {resume.length > 0 && <Section title="Continue de onde parou" items={resume} empty="" />}
      <Section title="Salvos" items={saved} empty="Nada guardado ainda. Toque no marcador de qualquer item para salvar e ver depois." />
      <Section title="Histórico" items={history} empty="Tudo o que você abrir aparece aqui, para ver de novo quando quiser." />
    </main>
  );
}
