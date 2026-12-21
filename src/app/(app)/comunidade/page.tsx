import { FeedView } from "@/components/feed-view";

export default async function CommunityPage({ searchParams }: PageProps<"/comunidade">) {
  const sp = await searchParams;
  return (
    <FeedView base="/comunidade" tabs={[{ key: "community", label: "Comunidade" }]} kinds={["community"]} type="community" lang={typeof sp.lang === "string" ? sp.lang : "all"}
      title="O que o pessoal está falando" sub="Assuntos do momento que muita gente comenta, mesmo sem virar notícia de portal: Google Em alta, Reddit, Mastodon e fóruns. Não é jornalismo, é o que está rolando nas conversas."
      kicker={(n) => `${n} ${n === 1 ? "conversa" : "conversas"} nos últimos dias`} empty="Nenhuma conversa com esse filtro. Ligue fontes de comunidade (Google Em alta, Reddit, Mastodon)." />
  );
}
