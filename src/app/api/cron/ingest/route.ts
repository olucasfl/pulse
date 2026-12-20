import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { ingestAll } from "@/lib/ingest/run";

export const maxDuration = 60;

/** Chamado pelo Vercel Cron (com `Authorization: Bearer $CRON_SECRET`) ou manualmente. */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const results = await ingestAll(createAdminClient());
  return NextResponse.json({
    sources: results.length,
    ok: results.filter((r) => r.ok).length,
    failed: results.filter((r) => !r.ok),
  });
}
