import { createClient } from "@supabase/supabase-js";
import { createLocalAdmin } from "@/lib/local/client";
import { isLocalMode } from "@/lib/local/mode";

/** Ignora RLS. Use apenas no servidor (coleta e gravação de itens). */
export function createAdminClient() {
  if (isLocalMode()) return createLocalAdmin();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("SUPABASE_SERVICE_ROLE_KEY não configurada");
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, { auth: { persistSession: false } });
}
