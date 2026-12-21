import Link from "next/link";
import { ItemCard } from "@/components/item-card";
import { PageHeader } from "@/components/page-header";
import { getRankedFeed } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";

const TYPES = [
  { key: "all", label: "Tudo" },
  { key: "video", label: "Vídeos" },
  { key: "podcast", label: "Podcasts" },
  { key: "news", label: "Notícias" },
  { key: "community", label: "Conversas" },
] as const;

export default async function FeedPage({ searchParams }: PageProps<"/feed">) {
  const sp = await searchParams;
  const type = typeof sp.type === "string" ? sp.type : "all";
  const db = await createClient();
  const { data } = await db.auth.getUser();
  const all = await getRankedFeed(db, data.user!.id);
  const items = type === "all" ? all : all.filter((i) => i.kind === type);

  return (
    <main className="mx-auto max-w-6xl">
      <PageHeader kicker={`${all.length} ${all.length === 1 ? "item" : "itens"} nos últimos dias`} title="Tudo o que chegou" sub="Ordenado pelo seu gosto: o que é novo e vem das fontes que você mais curte aparece primeiro." />
      <nav aria-label="Filtrar por tipo" className="mt-5 flex gap-2 overflow-x-auto pb-1">
        {TYPES.map((t) => (
          <Link key={t.key} href={t.key === "all" ? "/feed" : `/feed?type=${t.key}`}
            className="chip" aria-current={type === t.key}>
            {t.label}
          </Link>
        ))}
      </nav>
      {items.length === 0 ? (
        <p className="mt-12 rounded-3xl border border-dashed border-ln p-10 text-center text-mu">Nada com esse filtro por enquanto. Tente outro tipo ou <Link href="/sources" className="font-semibold text-tx underline underline-offset-4">ligue mais fontes</Link>.</p>
      ) : (
        <div className="mt-6 grid gap-x-5 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((i) => <ItemCard key={i.id} item={i} />)}
        </div>
      )}
    </main>
  );
}
