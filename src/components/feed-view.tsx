import { after } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { backfillCovers, ingestIds } from "@/lib/ingest/run";
import { isLocalMode } from "@/lib/local/mode";
import { FeedBody } from "@/components/feed-body";
import { PageHeader } from "@/components/page-header";
import { getRankedFeed } from "@/lib/data";
import { loadThemes } from "@/lib/themes-server";
import { createClient } from "@/lib/supabase/server";
import type { FeedEntry } from "@/lib/types";

import type { Tab } from "@/components/feed-body";
export type { Tab };

/** Uma fonte coletada há menos que isso não é coletada de novo ao abrir a página. */
const STALE_MS = 2 * 60 * 60_000;

const LANGS: Tab[] = [
  { key: "all", label: "Todos os idiomas" },
  { key: "pt", label: "Português" },
  { key: "en", label: "Inglês" },
];

/** Lista de itens com abas por tipo e filtro de idioma. Usada por /feed, /noticias e /assistir. */
export async function FeedView({ tema = "", tabs, kinds, title, sub, kicker, type, lang, empty, before, hideIds }: {
  tabs: Tab[];
  /** Temas selecionados na URL (?tema=a,b). */
  tema?: string;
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
  const [ranked, themes] = await Promise.all([getRankedFeed(db, data.user!.id), loadThemes(db, data.user!.id)]);
  // Entre uma coleta do cron e outra: ao abrir, atualiza as fontes da pessoa que estão velhas (mais de 2 h), depois de responder.
  if (!isLocalMode()) {
    const userId = data.user!.id;
    after(async () => {
      try {
        const admin = createAdminClient();
        const { data: subs } = await admin.from("user_sources").select("source_id").eq("user_id", userId);
        await ingestIds(admin, (subs ?? []).map((r) => r.source_id as string), { budgetMs: 25_000, cooldownMs: STALE_MS });
      } catch { /* o feed fica como está até a próxima coleta */ }
    });
  }
  const all = ranked.filter((i) => kinds.includes(i.kind));
  const hide = hideIds ?? new Set<string>();
  const pool = all.filter((i) => !hide.has(i.id));
  const tab = tabs.some((t) => t.key === type) ? type : tabs[0].key;
  const l = LANGS.some((x) => x.key === lang) ? lang : "all";

  return (
    <main className="mx-auto max-w-[90rem] pt-2">
      <PageHeader kicker={kicker(all.length)} title={title} sub={sub} />
      {before}
      {/* Abas e idioma trocam no navegador, sem ir ao servidor: a lista toda já veio nesta resposta. */}
      <FeedBody items={pool} tabs={tabs} langs={LANGS} kinds={kinds} initialType={tab} initialLang={l} initialTema={tema} themes={themes} empty={empty} />
    </main>
  );
}
