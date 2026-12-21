import { after } from "next/server";
import { CommunityBoard } from "@/components/community-board";
import { getCommunityAll, trendingSourceIds, type CommunityLang, type CommunityOrder } from "@/lib/data";
import { ingestIds } from "@/lib/ingest/run";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { loadThemes } from "@/lib/themes-server";

export const maxDuration = 60;

export default async function CommunityPage({ searchParams }: PageProps<"/comunidade">) {
  const sp = await searchParams;
  const lang: CommunityLang = sp.lang === "en" || sp.lang === "all" ? sp.lang : "pt";
  const order: CommunityOrder = sp.ordem === "recentes" ? "recentes" : "comentados";
  const fonte = typeof sp.fonte === "string" ? sp.fonte : "";

  const db = await createClient();
  const { data } = await db.auth.getUser();
  // Vem tudo (um top por idioma e a lista inteira): idioma, ordem e área trocam no navegador, sem nova ida ao servidor.
  const [{ tops, list, hasScores }, themes] = await Promise.all([getCommunityAll(db, data.user!.id), loadThemes(db, data.user!.id)]);

  // Atualiza as fontes "Em alta" depois de responder (no máximo a cada 10 min por fonte), para o ranking nunca ficar velho.
  after(async () => {
    try {
      const admin = createAdminClient();
      await ingestIds(admin, await trendingSourceIds(admin), { budgetMs: 25_000, cooldownMs: 10 * 60_000 });
    } catch { /* o ranking só fica como está */ }
  });

  return <CommunityBoard tops={tops} list={list} hasScores={hasScores} themes={themes} initial={{ lang, ordem: order, fonte, tema: typeof sp.tema === "string" ? sp.tema : "" }} />;
}
