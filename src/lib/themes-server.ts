import type { SupabaseClient } from "@supabase/supabase-js";
import { loadPrefs } from "./data";
import { buildThemes, type Theme } from "./themes";
import { loadTopics } from "./topics";

/** Temas da pessoa: pesquisa inicial + assuntos com peso + categorias das fontes ligadas. */
export async function loadThemes(db: SupabaseClient, userId: string): Promise<Theme[]> {
  const [{ answers }, topics, { data: subs }] = await Promise.all([
    loadPrefs(db, userId),
    loadTopics(db, userId),
    db.from("user_sources").select("sources(category)").eq("user_id", userId).overrideTypes<{ sources: { category: string | null } | null }[], { merge: false }>(),
  ]);
  return buildThemes({ answers, topics, sourceCategories: (subs ?? []).flatMap((r) => (r.sources?.category ? [r.sources.category] : [])) });
}
