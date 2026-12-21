import Link from "next/link";
import { after } from "next/server";
import { CommunityCard } from "@/components/community-card";
import { LiveRefresh } from "@/components/live-refresh";
import { PlayButton } from "@/components/play-button";
import { getCommunity, trendingSourceIds, type CommunityLang, type CommunityOrder } from "@/lib/data";
import { ingestIds } from "@/lib/ingest/run";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export const maxDuration = 60;

const LANGS: { key: CommunityLang; label: string }[] = [
  { key: "pt", label: "Português" },
  { key: "en", label: "Inglês" },
  { key: "all", label: "Todos" },
];
const ORDERS: { key: CommunityOrder; label: string }[] = [
  { key: "comentados", label: "Mais comentados" },
  { key: "recentes", label: "Mais recentes" },
];

export default async function CommunityPage({ searchParams }: PageProps<"/comunidade">) {
  const sp = await searchParams;
  const lang: CommunityLang = sp.lang === "en" || sp.lang === "all" ? sp.lang : "pt";
  const order: CommunityOrder = sp.ordem === "recentes" ? "recentes" : "comentados";

  const db = await createClient();
  const { data } = await db.auth.getUser();
  const { top, list, hasScores } = await getCommunity(db, data.user!.id, { lang, order });

  // Atualiza as fontes "Em alta" depois de responder (no máximo a cada 10 min por fonte), para o ranking nunca ficar velho.
  after(async () => {
    try {
      const admin = createAdminClient();
      await ingestIds(admin, await trendingSourceIds(admin), { budgetMs: 25_000, cooldownMs: 10 * 60_000 });
    } catch { /* o ranking só fica como está */ }
  });

  const fonte = typeof sp.fonte === "string" ? sp.fonte : "";
  const href = (l: CommunityLang, o: CommunityOrder, f = "") => {
    const q = new URLSearchParams();
    if (l !== "pt") q.set("lang", l);
    if (o !== "comentados") q.set("ordem", o);
    if (f) q.set("fonte", f);
    const s = q.toString();
    return s ? `/comunidade?${s}` : "/comunidade";
  };

  // Divisão por fonte: cada área com a sua contagem.
  const counts = new Map<string, number>();
  for (const i of list) counts.set(i.sourceTitle, (counts.get(i.sourceTitle) ?? 0) + 1);
  const areas = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  const shown = fonte ? list.filter((i) => i.sourceTitle === fonte) : list;
  const topics = top.slice(0, 10);

  return (
    <main className="mx-auto max-w-[90rem] pt-2">
      {/* Faixa de assuntos em movimento, com camadas que se deslocam na rolagem */}
      <section aria-label="Assuntos do momento" className="stage relative isolate overflow-hidden rounded-[1.75rem] px-5 py-8 md:rounded-[2.25rem] md:px-10 md:py-12">
        <span aria-hidden className="depth-1 absolute -left-16 -top-20 -z-10 size-72 rounded-full bg-ac/40 blur-3xl" />
        <span aria-hidden className="depth-2 absolute -bottom-24 right-10 -z-10 size-80 rounded-full bg-ac2/30 blur-3xl" />
        <p className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-wider text-white/70"><span className="live-dot" aria-hidden />{top.length + list.length} conversas agora</p>
        <h1 className="mt-2 max-w-3xl text-balance text-3xl font-bold leading-[1.05] tracking-tight text-white md:text-5xl">O que o pessoal está falando</h1>
        <p className="mt-3 max-w-2xl text-sm text-white/70 md:text-base">Assuntos do momento, mesmo sem virar notícia de portal. Não é jornalismo: é o que está rolando nas conversas.</p>
        {topics.length > 0 && (
          <div className="marquee-wrap mt-7" aria-hidden>
            <div className="marquee">
              {[...topics, ...topics].map((t, n) => (
                <span key={`${t.id}-${n}`} className="topic-pill !bg-white/10 !text-white !border-white/15"><b>{String((n % topics.length) + 1).padStart(2, "0")}</b>{t.title.length > 48 ? `${t.title.slice(0, 47)}…` : t.title}</span>
              ))}
            </div>
          </div>
        )}
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-[13rem_minmax(0,1fr)] xl:grid-cols-[13rem_minmax(0,1fr)_21rem]">
        {/* Esquerda: filtros e áreas */}
        <aside aria-label="Filtros" className="lg:sticky lg:top-20 lg:self-start">
          <LiveRefresh />
          <p className="eyebrow mt-4">Idioma</p>
          <nav aria-label="Filtrar por idioma" className="seg mt-2 !flex !w-full !flex-col !rounded-2xl [&>*]:!rounded-xl">
            {LANGS.map((x) => <Link key={x.key} href={href(x.key, order, fonte)} aria-current={lang === x.key}>{x.label}</Link>)}
          </nav>
          <p className="eyebrow mt-5">Ordem</p>
          <nav aria-label="Ordenar" className="seg mt-2 !flex !w-full !flex-col !rounded-2xl [&>*]:!rounded-xl">
            {ORDERS.map((x) => <Link key={x.key} href={href(lang, x.key, fonte)} aria-current={order === x.key}>{x.label}</Link>)}
          </nav>
          {areas.length > 0 && (
            <>
              <p className="eyebrow mt-5">Áreas</p>
              <ul className="mt-2 flex gap-2 overflow-x-auto pb-1 lg:grid lg:gap-1 lg:overflow-visible">
                <li><Link href={href(lang, order)} className="chip" aria-current={!fonte}>Todas <span className="font-mono text-xs text-mu">{list.length}</span></Link></li>
                {areas.map(([name, n]) => (
                  <li key={name}><Link href={href(lang, order, name)} className="chip max-w-full" aria-current={fonte === name}><span className="truncate">{name}</span> <span className="font-mono text-xs text-mu">{n}</span></Link></li>
                ))}
              </ul>
            </>
          )}
        </aside>

        {/* Centro: as conversas */}
        <section aria-labelledby="conversas" className="min-w-0 xl:order-none">
          <h2 id="conversas" className="sect-title">{fonte || "Conversas das suas fontes"}</h2>
          {shown.length > 0 ? (
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              {shown.map((i, n) => <CommunityCard key={i.id} item={i} delay={Math.min(n, 8)} />)}
            </div>
          ) : (
            <p className="mt-5 rounded-3xl border border-dashed border-ln p-8 text-center text-mu">
              Nenhuma conversa com esse filtro. <Link href="/sources" className="font-semibold text-tx underline underline-offset-4">Ajustar minhas fontes</Link>.
            </p>
          )}
        </section>

        {/* Direita: os 10 mais falados, só títulos */}
        <aside aria-labelledby="top10" className="lg:col-span-2 xl:col-span-1 xl:sticky xl:top-20 xl:self-start">
          <div className="surface p-5">
            <h2 id="top10" className="sect-title !text-xl">Mais comentados agora</h2>
            <p className="sect-sub">Cada fonte mede de um jeito; a ordem compara dentro da própria fonte.</p>
            {top.length > 0 ? (
              <ol className="mt-4 grid divide-y divide-ln">
                {top.map((i, n) => (
                  <li key={i.id} className="flex items-baseline gap-3 py-2.5">
                    <span className="w-6 shrink-0 font-mono text-sm font-semibold tabular-nums text-ac2" aria-hidden>{String(n + 1).padStart(2, "0")}</span>
                    <PlayButton item={i} className="min-w-0 text-left">
                      <span className="line-clamp-2 break-words text-sm font-semibold leading-snug tracking-tight">{i.title}</span>
                      <span className="mt-0.5 block truncate text-xs text-mu">{i.sourceTitle}{i.metric ? ` · ${i.metric}` : ""}</span>
                    </PlayButton>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="mt-4 text-sm text-mu">{hasScores ? "Nada com esse idioma no ranking agora. Tente Inglês ou Todos." : "O ranking aparece assim que as fontes Em alta forem coletadas. Recarregue em alguns instantes."}</p>
            )}
          </div>
        </aside>
      </div>
    </main>
  );
}
