import Link from "next/link";
import { ItemCard } from "@/components/item-card";
import { getBriefing } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";

function greeting() {
  const h = (new Date().getUTCHours() + 21) % 24; // horário de Brasília, sem horário de verão
  return h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite";
}

export default async function HomePage() {
  const db = await createClient();
  const { data } = await db.auth.getUser();
  const { briefing, feed } = await getBriefing(db, data.user!.id);
  const rest = feed.filter((f) => !briefing.some((b) => b.id === f.id)).slice(0, 12);

  if (feed.length === 0) {
    return (
      <main className="mx-auto max-w-xl pt-16 text-center">
        <h1 className="text-3xl font-semibold tracking-tight">{greeting()}</h1>
        <p className="mt-3 text-mu">Ainda não há nada para mostrar. A coleta roda uma vez por dia, ou você pode adicionar uma fonte agora e ela é coletada na hora.</p>
        <Link href="/sources" className="mt-6 inline-flex min-h-11 items-center rounded-full bg-tx px-6 font-semibold text-bg">Adicionar fontes</Link>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-6xl">
      <header className="pb-2 pt-6">
        <p className="font-mono text-[11px] uppercase tracking-wider text-mu">Seu briefing de hoje</p>
        <h1 className="mt-1 text-4xl font-bold tracking-tight">{greeting()}</h1>
        <p className="mt-1 text-mu">{briefing.length} itens escolhidos para você, a partir das suas fontes.</p>
      </header>
      <section className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {briefing.map((i) => <ItemCard key={i.id} item={i} />)}
      </section>
      {rest.length > 0 && (
        <section className="mt-10">
          <div className="mb-3 flex items-baseline justify-between">
            <h2 className="text-xl font-semibold tracking-tight">Mais para você</h2>
            <Link href="/feed" className="text-sm text-mu underline">Ver tudo</Link>
          </div>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {rest.map((i) => <ItemCard key={i.id} item={i} />)}
          </div>
        </section>
      )}
    </main>
  );
}
