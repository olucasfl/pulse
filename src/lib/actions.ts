"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "./supabase/server";
import { createAdminClient } from "./supabase/admin";
import { resolveSource } from "./ingest/resolve";
import { ingestSource } from "./ingest/run";

async function requireUser() {
  const db = await createClient();
  const { data } = await db.auth.getUser();
  if (!data.user) redirect("/login");
  return { db, user: data.user };
}

const text = (fd: FormData, key: string) => String(fd.get(key) ?? "").trim();

export async function signIn(_: string | null, fd: FormData): Promise<string | null> {
  const db = await createClient();
  const { error } = await db.auth.signInWithPassword({ email: text(fd, "email"), password: text(fd, "password") });
  if (error) return "E-mail ou senha incorretos.";
  redirect("/");
}

export async function signUp(_: string | null, fd: FormData): Promise<string | null> {
  const password = text(fd, "password");
  if (password.length < 8) return "A senha precisa ter pelo menos 8 caracteres.";
  const db = await createClient();
  const { data, error } = await db.auth.signUp({
    email: text(fd, "email"),
    password,
    options: { data: { display_name: text(fd, "name") } },
  });
  if (error) return error.message;
  if (!data.session) return "Conta criada. Confirme o e-mail que enviamos para entrar.";
  redirect("/");
}

export async function signOut() {
  const db = await createClient();
  await db.auth.signOut();
  redirect("/login");
}

async function upsertInteraction(itemId: string, patch: Record<string, unknown>) {
  const { db, user } = await requireUser();
  await db
    .from("interactions")
    .upsert({ user_id: user.id, item_id: itemId, updated_at: new Date().toISOString(), ...patch }, { onConflict: "user_id,item_id" });
  revalidatePath("/", "layout");
}

export async function setLike(itemId: string, value: -1 | 0 | 1) {
  await upsertInteraction(itemId, { liked: value });
}

export async function setSaved(itemId: string, saved: boolean) {
  await upsertInteraction(itemId, { saved });
}

export async function markOpened(itemId: string) {
  await upsertInteraction(itemId, { opened_at: new Date().toISOString() });
}

export async function setProgress(itemId: string, pct: number) {
  await upsertInteraction(itemId, { progress_pct: Math.max(0, Math.min(100, Math.round(pct))) });
}

export async function addSource(_: string | null, fd: FormData): Promise<string | null> {
  const { db, user } = await requireUser();
  try {
    const { feedUrl, feed } = await resolveSource(text(fd, "url"));
    const { data: existing } = await db.from("sources").select("id").eq("feed_url", feedUrl).maybeSingle();
    let id = existing?.id as string | undefined;
    if (!id) {
      const { data, error } = await db
        .from("sources")
        .insert({ kind: feed.kind, title: feed.title || new URL(feedUrl).hostname, feed_url: feedUrl, site_url: feed.siteUrl, created_by: user.id })
        .select("id")
        .single();
      if (error) return error.message;
      id = data.id as string;
      // Primeira coleta já aqui, para a fonte nova aparecer no feed na hora.
      await ingestSource(createAdminClient(), { id, kind: feed.kind, feed_url: feedUrl });
    }
    await db.from("user_sources").upsert({ user_id: user.id, source_id: id }, { onConflict: "user_id,source_id" });
  } catch (e) {
    return e instanceof Error ? e.message : "Não foi possível adicionar essa fonte.";
  }
  revalidatePath("/", "layout");
  return null;
}

export async function setSubscribed(sourceId: string, on: boolean) {
  const { db, user } = await requireUser();
  if (on) await db.from("user_sources").upsert({ user_id: user.id, source_id: sourceId }, { onConflict: "user_id,source_id" });
  else await db.from("user_sources").delete().eq("user_id", user.id).eq("source_id", sourceId);
  revalidatePath("/", "layout");
}
