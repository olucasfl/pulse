import { FeedView } from "@/components/feed-view";

const TABS = [
  { key: "all", label: "Tudo" },
  { key: "video", label: "Vídeos" },
  { key: "podcast", label: "Podcasts" },
  { key: "news", label: "Notícias" },
  { key: "community", label: "Comunidade" },
];

export const maxDuration = 60;

export default async function FeedPage({ searchParams }: PageProps<"/feed">) {
  const sp = await searchParams;
  return (
    <FeedView tema={typeof sp.tema === "string" ? sp.tema : ""} tabs={TABS} kinds={["news", "video", "podcast", "community"]} type={typeof sp.type === "string" ? sp.type : "all"} lang={typeof sp.lang === "string" ? sp.lang : "all"}
      title="Tudo o que chegou" sub="Ordenado pelo seu gosto: o que é novo e vem das fontes que você mais curte aparece primeiro."
      kicker={(n) => `${n} ${n === 1 ? "item" : "itens"} nos últimos dias`} empty="Nada com esse filtro por enquanto." />
  );
}
