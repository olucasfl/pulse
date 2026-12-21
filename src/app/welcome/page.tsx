import { redirect } from "next/navigation";
import { OnboardingWizard } from "@/components/onboarding-wizard";
import { loadPrefs } from "@/lib/data";
import { DEFAULT_ANSWERS } from "@/lib/onboarding";
import { createClient } from "@/lib/supabase/server";

// A última etapa busca as primeiras notícias nas fontes escolhidas; no Vercel isso precisa de prazo maior.
export const maxDuration = 60;

export default async function WelcomePage({ searchParams }: PageProps<"/welcome">) {
  const db = await createClient();
  const { data } = await db.auth.getUser();
  if (!data.user) redirect("/login");
  const redo = (await searchParams).refazer === "1";
  const { answers, onboarded } = await loadPrefs(db, data.user.id);
  if (onboarded && !redo) redirect("/");

  const meta = (data.user.user_metadata?.display_name as string | undefined)?.trim();
  const fromEmail = data.user.is_anonymous ? "" : (data.user.email ?? "").split("@")[0];
  const name = (meta || fromEmail).split(/\s+/)[0] || null;
  return <OnboardingWizard name={name} initial={answers ?? DEFAULT_ANSWERS} redo={redo} />;
}
