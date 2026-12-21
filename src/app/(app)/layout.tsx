import { ViewTransition } from "react";
import { redirect } from "next/navigation";
import { Nav } from "@/components/nav";
import { PlayerProvider } from "@/components/player";
import { firstName } from "@/lib/name";
import { createClient } from "@/lib/supabase/server";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const db = await createClient();
  const { data } = await db.auth.getUser();
  if (!data.user) redirect("/login");
  const name = firstName(data.user) ?? (data.user.is_anonymous ? "Visitante" : data.user.email ?? "");
  return (
    <PlayerProvider>
      <Nav name={name} />
      <div className="canvas px-4 pb-32 md:ml-[5.5rem] md:px-8 md:pb-10"><ViewTransition>{children}</ViewTransition></div>
    </PlayerProvider>
  );
}
