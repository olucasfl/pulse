import { FeedView } from "@/components/feed-view";

export const maxDuration = 60;

export default async function NewsPage({ searchParams }: PageProps<"/noticias">) {
  const sp = await searchParams;
  return (
    <FeedView tema={typeof sp.tema === "string" ? sp.tema : ""} tabs={[{ key: "news", label: "Notícias" }]} kinds={["news"]} type="news" lang={typeof sp.lang === "string" ? sp.lang : "all"}
      title="Notícias" sub="O que está acontecendo no Brasil e no mundo, das fontes que você ligou."
      kicker={(n) => `${n} ${n === 1 ? "notícia" : "notícias"} nos últimos dias`} empty="Nenhuma notícia com esse filtro." />
  );
}
