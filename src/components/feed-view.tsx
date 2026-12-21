import Link from "next/link";
import { after } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { backfillCovers } from "@/lib/ingest/run";
import { ItemCard } from "@/components/item-card";
import { PageHeader } from "@/components/page-header";
import { getRankedFeed } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import type { FeedEntry } from "@/lib/types";

export type Tab = { key: string; label: string };

const LANGS: Tab[] = [
  { key: "all", label: "Todos os idiomas" },
  { key: "pt", label: "Português" },
  { key: "en", label: "Inglês" },
];

/** Lista de itens com abas por tipo e filtro de idioma. Usada por /feed, /noticias e /assistir. */
export async function FeedView({ base, tabs, kinds, title, sub, kicker, type, lang, empty, before, hideIds }: {
  base: string;
  tabs: Tab[];
  /** Quais tipos entram nesta página. */
  kinds: FeedEntry["kind"][];
  title: string;
  sub: string;
  kicker: (n: number) => string;
  type: string;
  lang: string;
  empty: string;
  /** Bloco opcional acima da lista (ex.: "Em alta agora"). */
  before?: React.ReactNode;
  /** Itens que já aparecem no bloco de cima e não se repetem na lista. */
  hideIds?: Set<string>;
}) {
  if (kinds.includes("news")) {
    // Notícias sem capa: busca a imagem depois de responder, para não atrasar a página.
    after(async () => { try { await backfillCovers(createAdminClient()); } catch { /* sem capa por enquanto */ } });
  }

  const db = await createClient();
  const { data } = await db.auth.getUser();
  const all = (await getRankedFeed(db, data.user!.id)).filter((i) => kinds.includes(i.kind));
  const tab = tabs.some((t) => t.key === type) ? type : tabs[0].key;
  const l = LANGS.some((x) => x.key === lang) ? lang : "all";
  const items = all.filter((i) => !hideIds?.has(i.id)).filter((i) => (tab === tabs[0].key || i.kind === tab) && (l === "all" || i.lang === l));
  const href = (t: string, lg: string) => {
    const q = new URLSearchParams();
    if (t !== tabs[0].key) q.set("type", t);
    if (lg !== "all") q.set("lang", lg);
    const s = q.toString();
    return s ? `${base}?${s}` : base;
  };

  return (
    <main className="mx-auto max-w-6xl">
      <PageHeader kicker={kicker(all.length)} title={title} sub={sub} />
      {before}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        {tabs.length > 1 && (
          <nav aria-label="Filtrar por tipo" className="flex gap-2 overflow-x-auto pb-1">
            {tabs.map((t) => <Link key={t.key} href={href(t.key, l)} className="chip" aria-current={tab === t.key}>{t.label}</Link>)}
          </nav>
        )}
        <nav aria-label="Filtrar por idioma" className="flex gap-2 overflow-x-auto pb-1">
          {LANGS.map((x) => <Link key={x.key} href={href(tab, x.key)} className="chip" aria-current={l === x.key}>{x.label}</Link>)}
        </nav>
      </div>
      {items.length === 0 ? (
        <p className="mt-12 rounded-3xl border border-dashed border-ln p-10 text-center text-mu">{empty} <Link href="/sources" className="font-semibold text-tx underline underline-offset-4">Ajustar minhas fontes</Link>.</p>
      ) : (
        <div className="mt-6 grid gap-x-5 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((i) => <ItemCard key={i.id} item={i} />)}
        </div>
      )}
    </main>
  );
}
