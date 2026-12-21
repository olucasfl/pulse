import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isLocalMode } from "@/lib/local/mode";

export const dynamic = "force-dynamic";

const REQUIRED = ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY", "SUPABASE_SERVICE_ROLE_KEY", "CRON_SECRET"] as const;
const OPTIONAL = ["TELEGRAM_BOT_TOKEN", "TELEGRAM_WEBHOOK_SECRET", "NEXT_PUBLIC_TELEGRAM_BOT_USERNAME", "NEXT_PUBLIC_SITE_URL"] as const;

/**
 * Diagnóstico para o primeiro deploy: diz o que falta (só NOMES de variáveis, nunca valores)
 * e se o banco responde com as migrações aplicadas. 200 = pronto, 503 = há algo a corrigir.
 */
export async function GET() {
  const local = isLocalMode();
  const problems: string[] = [];
  const missingRequired = local ? [] : REQUIRED.filter((k) => !process.env[k]);
  for (const k of missingRequired) problems.push(`Falta a variável ${k} (Vercel → Settings → Environment Variables).`);

  let db: "ok" | "erro" | "não verificado" = "não verificado";
  if (missingRequired.length === 0) {
    try {
      const admin = createAdminClient();
      const sources = await admin.from("sources").select("id", { count: "exact", head: true });
      if (sources.error) throw new Error(`tabela sources: ${sources.error.message}`);
      if (!sources.count) problems.push("A tabela de fontes está vazia: rode supabase/seed.sql.");
      const tokens = await admin.from("api_tokens").select("scope", { head: true, count: "exact" });
      if (tokens.error) throw new Error("migração 0002/0003 não aplicada (api_tokens.scope).");
      db = "ok";
    } catch (e) {
      db = "erro";
      problems.push(`Banco: ${(e as Error).message}. Confira se rodou as migrações 0001, 0002 e 0003 e o seed.`);
    }
  }

  const body = {
    status: problems.length ? "atenção" : "ok",
    modo: local ? "local" : "supabase",
    banco: db,
    telegram: OPTIONAL.slice(0, 3).every((k) => process.env[k]) ? "configurado" : "desligado (opcional)",
    problemas: problems,
  };
  return NextResponse.json(body, { status: problems.length ? 503 : 200, headers: { "Cache-Control": "no-store" } });
}
