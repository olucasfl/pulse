import type { User } from "@supabase/supabase-js";

/** Primeiro nome para cumprimentar. Quem entrou sem conta não tem nome: devolve null. */
export function firstName(user: Pick<User, "user_metadata" | "email" | "is_anonymous">): string | null {
  const meta = (user.user_metadata?.display_name as string | undefined)?.trim();
  const fromEmail = user.is_anonymous ? "" : (user.email ?? "").split("@")[0].replace(/[._-]+/g, " ");
  const first = (meta || fromEmail).split(/\s+/)[0];
  if (!first || /\d{4,}/.test(first)) return null;
  return first.charAt(0).toUpperCase() + first.slice(1);
}
