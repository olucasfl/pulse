"use server";

import { isDone, swapWithNeighbour } from "@/lib/queue";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "./supabase/server";
import { createAdminClient } from "./supabase/admin";
import { addUserSource, refreshUserSources } from "./sources-core";
import { randomBytes } from "node:crypto";
import { generateToken, hashToken } from "./tokens";
import { safeNext } from "./oauth";
import { deleteTopic, saveTopic } from "./topics";
import { limited } from "./ratelimit";

/**
 * O player avisou que um vídeo não toca (privado, removido). Confere no YouTube (oEmbed) e, só se o YouTube
 * confirmar que ele não está mais acessível (401, 403 ou 404), tira o item do feed. Qualquer outra resposta
 * (ou falha de rede) mantém o item: um aviso do navegador sozinho nunca apaga nada.
 */
export async function reportUnplayable(itemId: string): Promise<{ removed: boolean }> {
  const { user } = await requireUser();
  if (limited(`unplayable:${user.id}`, 10)) return { removed: false };
  const admin = createAdminClient();
  const { data } = await admin.from("items").select("id, kind, embed_id").eq("id", itemId).maybeSingle<{ id: string; kind: string; embed_id: string | null }>();
  if (!data || data.kind !== "video" || !data.embed_id || !/^[A-Za-z0-9_-]{6,20}$/.test(data.embed_id)) return { removed: false };
  try {
    const r = await fetch(`https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${data.embed_id}`)}&format=json`, { signal: AbortSignal.timeout(6000), cache: "no-store" });
    if (![401, 403, 404].includes(r.status)) return { removed: false };
  } catch { return { removed: false }; }
  const { error } = await admin.from("items").delete().eq("id", itemId);
  if (error) return { removed: false };
  revalidatePath("/", "layout");
  return { removed: true };
}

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

async function upsertInteraction(itemId: string, patch: Record<string, unknown>, revalidate = true) {
  const { db, user } = await requireUser();
  await db
    .from("interactions")
    .upsert({ user_id: user.id, item_id: itemId, updated_at: new Date().toISOString(), ...patch }, { onConflict: "user_id,item_id" });
  if (revalidate) revalidatePath("/", "layout");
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

// A fila vive em coluna própria (migração 0011): se ela não existir, estas chamadas só falham em silêncio.
export async function setQueued(itemId: string, on: boolean) {
  const { db, user } = await requireUser();
  await db.from("interactions").upsert({ user_id: user.id, item_id: itemId, updated_at: new Date().toISOString(), queued_at: on ? new Date().toISOString() : null }, { onConflict: "user_id,item_id" });
  revalidatePath("/", "layout");
}

export async function dequeueItem(itemId: string) {
  const { db, user } = await requireUser();
  await db.from("interactions").update({ queued_at: null }).eq("user_id", user.id).eq("item_id", itemId).not("queued_at", "is", null);
  revalidatePath("/", "layout");
}

export async function moveQueued(itemId: string, dir: -1 | 1) {
  const { db, user } = await requireUser();
  const { data } = await db.from("interactions").select("item_id, queued_at").eq("user_id", user.id).not("queued_at", "is", null).overrideTypes<{ item_id: string; queued_at: string }[], { merge: false }>();
  const swap = swapWithNeighbour((data ?? []).map((r) => ({ id: r.item_id, queuedAt: r.queued_at })), itemId, dir);
  if (!swap) return;
  for (const r of swap) await db.from("interactions").update({ queued_at: r.queuedAt }).eq("user_id", user.id).eq("item_id", r.id);
  revalidatePath("/", "layout");
}

export async function setProgress(itemId: string, pct: number, final = false) {
  // Salvamentos periódicos não recarregam as telas; só o último (ao pausar, sair ou fechar) atualiza "Continue de onde parou".
  await upsertInteraction(itemId, { progress_pct: Math.max(0, Math.min(100, Math.round(pct))) }, final);
  // Concluído: sai da fila "Ver depois".
  if (final && isDone(pct)) await dequeueItem(itemId);
}

export async function addSource(_: string | null, fd: FormData): Promise<string | null> {
  const { db, user } = await requireUser();
  try {
    await addUserSource(db, user.id, text(fd, "url"), text(fd, "kind"));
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

/** "Não quero essa": a fonte não volta a ser sugerida. Não desliga nem apaga nada. Devolve false se a migração 0012 não rodou (a sugestão só some até recarregar). */
export async function dismissSource(sourceId: string): Promise<boolean> {
  const { db, user } = await requireUser();
  const { error } = await db.from("dismissed_sources").upsert({ user_id: user.id, source_id: sourceId }, { onConflict: "user_id,source_id" });
  if (error) return false;
  revalidatePath("/", "layout");
  return true;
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
  revalidatePath("/library");
}

export async function deleteTrack(trackId: string) {
  const { db } = await requireUser();
  await db.from("tracks").delete().eq("id", trackId);
  revalidatePath("/library");
}

export async function addToTrack(trackId: string, fd: FormData) {
  const { db } = await requireUser();
  const itemId = text(fd, "item");
  if (!itemId) return;
  const { count } = await db.from("track_entries").select("id", { count: "exact", head: true }).eq("track_id", trackId);
  await db.from("track_entries").upsert({ track_id: trackId, item_id: itemId, position: count ?? 0 }, { onConflict: "track_id,item_id", ignoreDuplicates: true });
  revalidatePath("/library");
}

export async function setEntryDone(entryId: string, done: boolean) {
  const { db } = await requireUser();
  await db.from("track_entries").update({ done }).eq("id", entryId);
  revalidatePath("/library");
}

export async function removeEntry(entryId: string) {
  const { db } = await requireUser();
  await db.from("track_entries").delete().eq("id", entryId);
  revalidatePath("/library");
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
  const msg = await refreshUserSources(db, user.id);
  revalidatePath("/", "layout");
  return msg;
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

/**
 * Apaga o que o Pulse aprendeu do que você abriu e assistiu: histórico de abertos, progresso de vídeos e podcasts e os pesos aprendidos.
 * Curtidas, "não quero ver" e itens salvos ficam (e continuam influenciando); remova-os um a um se quiser.
 */
export async function clearLearned() {
  const { db, user } = await requireUser();
  // Linhas que só tinham histórico e progresso somem; as que têm curtida, rejeição ou salvo só perdem o histórico.
  await db.from("interactions").delete().eq("user_id", user.id).eq("liked", 0).eq("saved", false);
  await db.from("interactions").update({ opened_at: null, progress_pct: 0 }).eq("user_id", user.id);
  // Pesos aprendidos voltam ao padrão (se a migração 0010 ainda não rodou, o erro é ignorado).
  await Promise.resolve(db.from("profiles").update({ learned: null }).eq("id", user.id)).catch(() => undefined);
  revalidatePath("/", "layout");
}
