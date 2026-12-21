import Link from "next/link";
import { after } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { backfillCovers } from "@/lib/ingest/run";
import { Compact, Feature, Tile } from "@/components/cards";
import { Empty } from "@/components/empty";
import { ShelfSection } from "@/components/section";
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

  const news = kinds.length === 1 && kinds[0] === "news";
  const [lead, ...rest] = items;
  const side = rest.slice(0, 4);
  const more = rest.slice(4);
  const W = "w-[15.5rem] md:w-[19rem]";
  const splitMedia = kinds.length === 2 && !kinds.includes("news") && kinds.includes("video") && tab === tabs[0].key;

  return (
    <main className="mx-auto max-w-[90rem] pt-2">
      <PageHeader kicker={kicker(all.length)} title={title} sub={sub} />
      {before}
      <div className="mt-6 flex flex-wrap items-end justify-between gap-3 border-b border-ln">
        {tabs.length > 1 ? (
          <nav aria-label="Filtrar por tipo" className="tabs !border-0">
            {tabs.map((t) => <Link key={t.key} href={href(t.key, l)} className="tab" aria-current={tab === t.key ? "page" : undefined}>{t.label}</Link>)}
          </nav>
        ) : <span />}
        <nav aria-label="Filtrar por idioma" className="seg mb-2">
          {LANGS.map((x) => <Link key={x.key} href={href(tab, x.key)} aria-current={l === x.key}>{x.label}</Link>)}
        </nav>
      </div>
      {items.length === 0 ? (
        <div className="mt-8"><Empty title={empty} action={<Link href="/sources" className="btn-ghost">Ajustar minhas fontes</Link>}>Ligue mais fontes ou troque o filtro.</Empty></div>
      ) : news ? (
        <>
          <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
            <Feature item={lead} tall priority />
            <div className="surface flex flex-col divide-y divide-ln p-3">
              {side.map((i) => <div key={i.id} className="py-2 first:pt-0 last:pb-0"><Compact item={i} /></div>)}
            </div>
          </div>
          {more.length > 0 && (
            <div className="mt-10 grid gap-x-5 gap-y-9 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
              {more.map((i) => <Tile key={i.id} item={i} />)}
            </div>
          )}
        </>
      ) : splitMedia ? (
        <>
          <div className="mt-6"><Feature item={lead} tall priority /></div>
          {(["video", "podcast"] as const).map((k) => {
            const list = rest.filter((i) => i.kind === k);
            return list.length ? (
              <ShelfSection key={k} title={k === "video" ? "Vídeos" : "Podcasts"} href={href(k, l)} sub={k === "video" ? "Dos canais que você acompanha." : "Episódios novos."}>
                {list.map((i) => <Tile key={i.id} item={i} className={W} />)}
              </ShelfSection>
            ) : null;
          })}
        </>
      ) : (
        <div className="mt-6 grid gap-x-5 gap-y-9 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {items.map((i, n) => <Tile key={i.id} item={i} priority={n < 4} />)}
        </div>
      )}
    </main>
  );
}
