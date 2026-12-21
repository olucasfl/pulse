import Link from "next/link";
import { ItemCard } from "@/components/item-card";
import { getRankedFeed } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";

const TYPES = [
  { key: "all", label: "Tudo" },
  { key: "video", label: "Vídeos" },
  { key: "podcast", label: "Podcasts" },
  { key: "news", label: "Notícias" },
  { key: "community", label: "Comunidade" },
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
      <h1 className="pt-6 text-4xl font-bold tracking-tight">Feed</h1>
      <nav aria-label="Filtrar por tipo" className="mt-4 flex gap-2 overflow-x-auto pb-1">
        {TYPES.map((t) => (
          <Link key={t.key} href={t.key === "all" ? "/feed" : `/feed?type=${t.key}`}
            className="chip" aria-current={type === t.key}>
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
