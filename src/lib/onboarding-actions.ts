"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createAdminClient } from "./supabase/admin";
import { createClient } from "./supabase/server";
import { ingestIds } from "./ingest/run";
import { pickSources, topicsFor, validateAnswers, type CatalogSource } from "./onboarding";
import type { ItemKind } from "./ingest/types";

async function requireUser() {
  const db = await createClient();
  const { data } = await db.auth.getUser();
  if (!data.user) redirect("/login");
  return { db, user: data.user };
}

/** Marca como feita, guarda as respostas e busca o conteúdo das fontes já na hora. */
async function finish(db: Awaited<ReturnType<typeof createClient>>, userId: string, answers: ReturnType<typeof validateAnswers> | null, sourceIds: string[]) {
  const { error } = await db.from("profiles").upsert(
    { id: userId, onboarded_at: new Date().toISOString(), ...(answers ? { prefs: answers, interests: answers.interests } : {}) },
    { onConflict: "id" },
  );
  if (error) throw new Error("Não foi possível salvar o seu perfil.");
  // A primeira coleta precisa escrever em `items` (só a chave de serviço pode) e não pode deixar o Início vazio.
  await ingestIds(createAdminClient(), sourceIds, { budgetMs: 35_000 }).catch(() => undefined);
  revalidatePath("/", "layout");
  redirect("/?novo=1");
}

export async function finishOnboarding(input: unknown): Promise<{ error: string } | void> {
  const { db, user } = await requireUser();
  const answers = validateAnswers(input);
  const cols = "id, kind, title, category, lang, is_default";
  let { data: rows, error } = await db.from("sources").select(cols).is("created_by", null);
  if (error || !rows?.length) {
    // O catálogo é público: se a leitura da sessão falhar, tenta pelo servidor.
    const r2 = await createAdminClient().from("sources").select(cols).is("created_by", null);
    if (r2.data?.length) { rows = r2.data; error = null; } else error = r2.error ?? error;
  }
  if (error) return { error: `Não consegui ler o catálogo de fontes: ${error.message}` };
  if (!rows?.length) return { error: "O catálogo de fontes está vazio. Rode o seed.sql no Supabase e tente de novo." };
  const catalog: CatalogSource[] = rows.map((r) => ({ id: r.id as string, kind: r.kind as ItemKind, title: r.title as string, category: (r.category as string | null) ?? null, lang: (r.lang as "pt" | "en" | null) ?? null, isDefault: Boolean(r.is_default) }));
  const { ids } = pickSources(catalog, answers);

  // As fontes que a própria pessoa adicionou continuam; o resto passa a ser a seleção nova.
  const { data: mine } = await db.from("sources").select("id").eq("created_by", user.id);
  const keep = (mine ?? []).map((r) => r.id as string);
  await db.from("user_sources").delete().eq("user_id", user.id);
  const all = [...new Set([...keep, ...ids])];
  const { error: subErr } = await db.from("user_sources").insert(all.map((source_id) => ({ user_id: user.id, source_id })));
  if (subErr) return { error: "Não foi possível salvar as fontes escolhidas." };

  await db.from("user_topics").delete().eq("user_id", user.id);
  const topics = topicsFor(answers);
  if (topics.length) await db.from("user_topics").insert(topics.map((t) => ({ user_id: user.id, topic: t.topic, weight: t.weight })));

  await finish(db, user.id, answers, all);
}

/** Pular: fica com as fontes iniciais (o cadastro já assina) e busca o conteúdo mesmo assim. */
export async function skipOnboarding(): Promise<{ error: string } | void> {
  const { db, user } = await requireUser();
  const { data: subs } = await db.from("user_sources").select("source_id").eq("user_id", user.id);
  let ids = (subs ?? []).map((r) => r.source_id as string);
  if (ids.length === 0) {
    const { data: def } = await db.from("sources").select("id").eq("is_default", true);
    ids = (def ?? []).map((r) => r.id as string);
    if (ids.length) await db.from("user_sources").insert(ids.map((source_id) => ({ user_id: user.id, source_id })));
  }
  await finish(db, user.id, null, ids);
}
