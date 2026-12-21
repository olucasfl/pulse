import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { ingestAll, backfillCovers } from "@/lib/ingest/run";
import { sendDailyBriefings } from "@/lib/telegram";

export const maxDuration = 60;

/** Chamado pelo Vercel Cron (com `Authorization: Bearer $CRON_SECRET`) ou manualmente. */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const db = createAdminClient();
  const results = await ingestAll(db);
  const covers = await backfillCovers(db, { limit: 40, budgetMs: 20_000, minGapMs: 0 });
  // O cron extra do Render usa ?skip=telegram para coletar sem reenviar o briefing.
  const skipTelegram = request.nextUrl.searchParams.get("skip") === "telegram";
  const telegram = skipTelegram ? { skipped: true as const } : await sendDailyBriefings(db);
  return NextResponse.json({
    telegram,
    covers,
    sources: results.length,
    ok: results.filter((r) => r.ok).length,
    failed: results.filter((r) => !r.ok),
  });
}
