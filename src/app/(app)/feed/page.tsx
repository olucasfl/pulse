import Link from "next/link";
import { ItemCard } from "@/components/item-card";
import { getRankedFeed } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";

const TYPES = [
  { key: "all", label: "Tudo" },
  { key: "video", label: "Vídeos" },
  { key: "podcast", label: "Podcasts" },
  { key: "news", label: "Notícias" },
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
      <h1 className="pt-6 text-3xl font-bold tracking-tight">Feed</h1>
      <nav aria-label="Filtrar por tipo" className="mt-4 flex gap-2 overflow-x-auto pb-1">
        {TYPES.map((t) => (
          <Link key={t.key} href={t.key === "all" ? "/feed" : `/feed?type=${t.key}`}
            className={`inline-flex min-h-11 shrink-0 items-center rounded-full border px-4 ${type === t.key ? "border-tx bg-tx font-semibold text-bg" : "border-ln text-mu hover:bg-sf2"}`}>
            {t.label}
          </Link>
        ))}
      </nav>
      {items.length === 0 ? (
        <p className="mt-10 text-mu">Nada por aqui ainda. <Link href="/sources" className="underline">Adicione fontes</Link>.</p>
      ) : (
        <div className="mt-5 grid gap-x-4 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((i) => <ItemCard key={i.id} item={i} />)}
        </div>
      )}
    </main>
  );
}
