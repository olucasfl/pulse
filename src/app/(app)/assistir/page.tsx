import { FeedView } from "@/components/feed-view";

const TABS = [
  { key: "all", label: "Vídeos e podcasts" },
  { key: "video", label: "Vídeos" },
  { key: "podcast", label: "Podcasts" },
];

export default async function WatchPage({ searchParams }: PageProps<"/assistir">) {
  const sp = await searchParams;
  return (
    <FeedView tema={typeof sp.tema === "string" ? sp.tema : ""} tabs={TABS} kinds={["video", "podcast"]} type={typeof sp.type === "string" ? sp.type : "all"} lang={typeof sp.lang === "string" ? sp.lang : "all"}
      title="Para assistir e ouvir" sub="Canais do YouTube e podcasts para encher o seu dia com conteúdo de verdade."
      kicker={(n) => `${n} ${n === 1 ? "episódio ou vídeo" : "episódios e vídeos"} recentes`} empty="Nada com esse filtro por enquanto." />
  );
}
