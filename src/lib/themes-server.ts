import type { SupabaseClient } from "@supabase/supabase-js";
import { loadPrefs } from "./data";
import { buildThemes, type Theme } from "./themes";
import { loadTopics } from "./topics";

/** Temas da pessoa: pesquisa inicial + assuntos com peso + categorias das fontes ligadas. */
export async function loadThemes(db: SupabaseClient, userId: string): Promise<Theme[]> {
  const [{ answers }, topics, { data: subs }] = await Promise.all([
    loadPrefs(db, userId),
    loadTopics(db, userId),
    db.from("user_sources").select("source_id").eq("user_id", userId),
  ]);
  const ids = (subs ?? []).map((r) => r.source_id as string);
  const { data: cats } = ids.length ? await db.from("sources").select("category").in("id", ids) : { data: [] as { category: string | null }[] };
  return buildThemes({ answers, topics, sourceCategories: (cats ?? []).flatMap((r) => (r.category ? [r.category as string] : [])) });
}
