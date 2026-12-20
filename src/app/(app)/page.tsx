import Link from "next/link";
import { Billboard } from "@/components/billboard";
import { ItemCard } from "@/components/item-card";
import { RefreshButton } from "@/components/refresh-button";
import { RowSection } from "@/components/row-section";
import { getBriefing } from "@/lib/data";
import { isLocalMode } from "@/lib/local/mode";
import { createClient } from "@/lib/supabase/server";

function greeting() {
  const h = (new Date().getUTCHours() + 21) % 24; // horário de Brasília
  return h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite";
}

const W = "w-[17rem] md:w-[19rem]";

export default async function HomePage() {
  const db = await createClient();
  const { data } = await db.auth.getUser();
  const { briefing, feed } = await getBriefing(db, data.user!.id);

  if (feed.length === 0) {
    return (
      <main className="mx-auto grid max-w-xl justify-items-center gap-4 pt-20 text-center">
        <h1 className="text-4xl font-bold tracking-tight"><span className="gradient-text">{greeting()}</span></h1>
        {isLocalMode() ? (
          <>
            <p className="text-mu">Buscando o seu primeiro conteúdo nas fontes padrão. Leva alguns segundos.</p>
            <RefreshButton auto className="btn-primary" />
          </>
        ) : (
          <p className="text-mu">Ainda não há nada para mostrar. A coleta roda uma vez por dia. Você também pode adicionar uma fonte agora: ela é coletada na hora.</p>
        )}
        <Link href="/sources" className="btn-ghost mt-2">Adicionar fontes</Link>
      </main>
    );
  }

  const [hero, ...restBriefing] = briefing;
  const used = new Set(briefing.map((b) => b.id));
  const resume = feed.filter((f) => f.progressPct > 0 && f.progressPct < 100);
  const by = (kind: "video" | "podcast" | "news") => feed.filter((f) => f.kind === kind && !used.has(f.id)).slice(0, 10);

  return (
    <main className="mx-auto max-w-7xl">
      {hero && <Billboard item={hero} greeting={greeting()} count={briefing.length} />}
      {restBriefing.length > 0 && (
        <RowSection title="Seu briefing de hoje">
          {restBriefing.map((i) => <ItemCard key={i.id} item={i} className={W} />)}
        </RowSection>
      )}
      {resume.length > 0 && (
        <RowSection title="Continuar" href="/library">
          {resume.map((i) => <ItemCard key={i.id} item={i} className={W} />)}
        </RowSection>
      )}
      {([["video", "Vídeos para hoje"], ["podcast", "Podcasts"], ["news", "Notícias"]] as const).map(([kind, title]) => {
        const items = by(kind);
        return items.length ? (
          <RowSection key={kind} title={title} href={`/feed?type=${kind}`}>
            {items.map((i) => <ItemCard key={i.id} item={i} className={W} />)}
          </RowSection>
        ) : null;
      })}
    </main>
  );
}
