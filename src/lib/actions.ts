"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "./supabase/server";
import { createAdminClient } from "./supabase/admin";
import { resolveSource } from "./ingest/resolve";
import { inferKind } from "./ingest/community";
import { ingestAll, ingestIds, ingestSource } from "./ingest/run";
import { isLocalMode } from "./local/mode";
import { randomBytes } from "node:crypto";
import { generateToken, hashToken } from "./tokens";
import { safeNext } from "./oauth";
import { deleteTopic, saveTopic } from "./topics";

async function requireUser() {
  const db = await createClient();
  const { data } = await db.auth.getUser();
  if (!data.user) redirect("/login");
  return { db, user: data.user };
}

const text = (fd: FormData, key: string) => String(fd.get(key) ?? "").trim();

export async function signIn(_: string | null, fd: FormData): Promise<string | null> {
  const next = safeNext(fd.get("next"));
  const db = await createClient();
  const { error } = await db.auth.signInWithPassword({ email: text(fd, "email"), password: text(fd, "password") });
  if (error) return "E-mail ou senha incorretos.";
  redirect(next);
}

export async function signUp(_: string | null, fd: FormData): Promise<string | null> {
  const next = safeNext(fd.get("next"));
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
  redirect(next);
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
    const kind = inferKind(feedUrl, feed.kind, text(fd, "kind"));
    const { data: existing } = await db.from("sources").select("id").eq("feed_url", feedUrl).maybeSingle();
    let id = existing?.id as string | undefined;
    if (!id) {
      const { data, error } = await db
        .from("sources")
        .insert({ kind, title: feed.title || new URL(feedUrl).hostname, feed_url: feedUrl, site_url: feed.siteUrl, created_by: user.id })
        .select("id")
        .single();
      if (error) return error.message;
      id = data.id as string;
      // Primeira coleta já aqui, para a fonte nova aparecer no feed na hora.
      await ingestSource(createAdminClient(), { id, kind, feed_url: feedUrl });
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

/** Liga ou desliga várias fontes de uma vez (ex.: tudo o que o filtro atual mostra). */
export async function setManySubscribed(sourceIds: string[], on: boolean) {
  const { db, user } = await requireUser();
  const ids = sourceIds.slice(0, 500);
  if (ids.length === 0) return;
  if (on) await db.from("user_sources").upsert(ids.map((source_id) => ({ user_id: user.id, source_id })), { onConflict: "user_id,source_id" });
  else await db.from("user_sources").delete().eq("user_id", user.id).in("source_id", ids);
  revalidatePath("/", "layout");
}

/** Remove uma fonte que a própria pessoa adicionou. Se mais alguém assina, só deixa de assinar. */
export async function removeCustomSource(sourceId: string) {
  const { db, user } = await requireUser();
  const { data: src } = await db.from("sources").select("id, created_by").eq("id", sourceId).maybeSingle();
  await db.from("user_sources").delete().eq("user_id", user.id).eq("source_id", sourceId);
  if (src && src.created_by === user.id) {
    const admin = createAdminClient();
    const { count } = await admin.from("user_sources").select("user_id", { count: "exact", head: true }).eq("source_id", sourceId);
    if (!count) await admin.from("sources").delete().eq("id", sourceId);
  }
  revalidatePath("/", "layout");
}

// ---------- Entrada sem conta e conta ----------

export async function signInGuest(fd?: FormData) {
  const next = safeNext(fd?.get("next"));
  const db = await createClient();
  const { error } = await db.auth.signInAnonymously();
  if (error) redirect("/login?erro=sem-conta");
  redirect(next);
}

export async function upgradeAccount(_: string | null, fd: FormData): Promise<string | null> {
  const { db } = await requireUser();
  const password = text(fd, "password");
  if (password.length < 8) return "A senha precisa ter pelo menos 8 caracteres.";
  const { error } = await db.auth.updateUser({ email: text(fd, "email"), password });
  if (error) return error.message;
  revalidatePath("/", "layout");
  return "Pronto. Se pedirmos, confirme o e-mail que enviamos.";
}

// ---------- Trilhas ----------

export async function createTrack(fd: FormData) {
  const { db, user } = await requireUser();
  const title = text(fd, "title").slice(0, 120);
  if (title) await db.from("tracks").insert({ user_id: user.id, title });
  revalidatePath("/tracks");
}

export async function deleteTrack(trackId: string) {
  const { db } = await requireUser();
  await db.from("tracks").delete().eq("id", trackId);
  revalidatePath("/tracks");
}

export async function addToTrack(trackId: string, fd: FormData) {
  const { db } = await requireUser();
  const itemId = text(fd, "item");
  if (!itemId) return;
  const { count } = await db.from("track_entries").select("id", { count: "exact", head: true }).eq("track_id", trackId);
  await db.from("track_entries").upsert({ track_id: trackId, item_id: itemId, position: count ?? 0 }, { onConflict: "track_id,item_id", ignoreDuplicates: true });
  revalidatePath("/tracks");
}

export async function setEntryDone(entryId: string, done: boolean) {
  const { db } = await requireUser();
  await db.from("track_entries").update({ done }).eq("id", entryId);
  revalidatePath("/tracks");
}

export async function removeEntry(entryId: string) {
  const { db } = await requireUser();
  await db.from("track_entries").delete().eq("id", entryId);
  revalidatePath("/tracks");
}

// ---------- Assistentes (MCP) ----------

export async function createApiToken(_: { token?: string; error?: string } | null, fd: FormData) {
  const { db, user } = await requireUser();
  const name = text(fd, "name").slice(0, 60) || "Meu assistente";
  const token = generateToken();
  const { error } = await db.from("api_tokens").insert({ user_id: user.id, name, scope: text(fd, "scope") === "write" ? "write" : "read", token_hash: hashToken(token) });
  if (error) return { error: "Não foi possível criar o acesso." };
  revalidatePath("/account");
  return { token };
}

export async function revokeApiToken(id: string) {
  const { db } = await requireUser();
  await db.from("api_tokens").delete().eq("id", id);
  revalidatePath("/account");
}

// ---------- Telegram ----------

export async function startTelegramLink() {
  const { db, user } = await requireUser();
  const code = randomBytes(6).toString("base64url");
  await db.from("telegram_links").upsert({ user_id: user.id, link_code: code, chat_id: null, linked_at: null }, { onConflict: "user_id" });
  revalidatePath("/account");
}

export async function setTelegramDaily(on: boolean) {
  const { db, user } = await requireUser();
  await db.from("telegram_links").update({ daily: on }).eq("user_id", user.id);
  revalidatePath("/account");
}

export async function unlinkTelegram() {
  const { db, user } = await requireUser();
  await db.from("telegram_links").delete().eq("user_id", user.id);
  revalidatePath("/account");
}

// ---------- Modo local ----------

/**
 * Busca as fontes agora. Localmente coleta tudo. No Supabase coleta só as fontes de quem pediu,
 * pulando as coletadas há menos de 10 minutos (o cron diário cuida do resto).
 */
export async function refreshNow(): Promise<string> {
  const { db, user } = await requireUser();
  if (isLocalMode()) {
    const results = await ingestAll(createAdminClient());
    const ok = results.filter((r) => r.ok).length;
    const items = results.reduce((n, r) => n + (r.ok ? r.items : 0), 0);
    revalidatePath("/", "layout");
    return `${ok} de ${results.length} fontes atualizadas, ${items} itens.`;
  }
  const { data: subs } = await db.from("user_sources").select("source_id").eq("user_id", user.id);
  const ids = (subs ?? []).map((r) => r.source_id as string);
  if (ids.length === 0) return "Você não tem fontes ligadas. Abra Fontes e ligue algumas.";
  const { results, skipped } = await ingestIds(createAdminClient(), ids, { budgetMs: 40_000, cooldownMs: 10 * 60_000 });
  revalidatePath("/", "layout");
  if (results.length === 0) return "Tudo já está atualizado (coletado há poucos minutos).";
  const ok = results.filter((r) => r.ok).length;
  const items = results.reduce((n, r) => n + (r.ok ? r.items : 0), 0);
  return `${ok} de ${results.length} fontes atualizadas, ${items} itens${skipped ? `. ${skipped} já estavam em dia` : ""}.`;
}

export async function setTopic(_prev: string | null, form: FormData): Promise<string | null> {
  const { db, user } = await requireUser();
  try {
    await saveTopic(db, user.id, form.get("topic"), form.get("weight"));
  } catch (e) {
    return e instanceof Error ? e.message : "Não foi possível salvar o assunto.";
  }
  revalidatePath("/", "layout");
  return null;
}

export async function removeTopic(topic: string) {
  const { db, user } = await requireUser();
  await deleteTopic(db, user.id, topic);
  revalidatePath("/", "layout");
}
