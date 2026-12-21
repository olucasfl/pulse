import { describe, expect, it } from "vitest";
import { fixTrendsUrl, heatMap, metricLabel, topCommented, type Scored } from "../community-rank";
import { parseFeed, parseHnScore, parseTraffic } from "../ingest/rss";

const TRENDS = `<?xml version="1.0"?><rss version="2.0" xmlns:ht="https://trends.google.com/trending/rss"><channel><title>Daily Search Trends</title><link>https://trends.google.com/trending/rss?geo=BR</link>
<item><title>copa do mundo</title><ht:approx_traffic>2M+</ht:approx_traffic><link>https://trends.google.com/trending/rss?geo=BR</link><pubDate>Sat, 20 Dec 2026 10:00:00 GMT</pubDate>
<ht:news_item><ht:news_item_title>Brasil vence na estreia</ht:news_item_title><ht:news_item_url>https://portal.exemplo.com/brasil-vence</ht:news_item_url><ht:news_item_source>Portal</ht:news_item_source></ht:news_item>
<ht:news_item><ht:news_item_title>Outra</ht:news_item_title><ht:news_item_url>https://outro.com/x</ht:news_item_url><ht:news_item_source>Outro</ht:news_item_source></ht:news_item></item>
<item><title>wnba</title><ht:approx_traffic>200+</ht:approx_traffic><link>https://trends.google.com/trending/rss?geo=BR</link><pubDate>Sat, 20 Dec 2026 11:00:00 GMT</pubDate></item>
</channel></rss>`;

describe("Google Trends", () => {
  it("usa a 1ª notícia como link, busca quando não há notícia, lê o tráfego e separa os itens", () => {
    const f = parseFeed(TRENDS);
    expect(f.items).toHaveLength(2);
    const [a, b] = f.items;
    expect(a.url).toBe("https://portal.exemplo.com/brasil-vence");
    expect(a.summary).toBe("Brasil vence na estreia (Portal)");
    expect(a.score).toBe(2_000_000);
    expect(b.url).toBe("https://www.google.com/search?q=wnba");
    expect(b.score).toBe(200);
    expect(a.guid).not.toBe(b.guid);
    for (const i of f.items) expect(i.url).not.toContain("trends.google.com/trending/rss");
  });
  it("parseTraffic entende as faixas", () => {
    expect(parseTraffic("200+")).toBe(200);
    expect(parseTraffic("1000+")).toBe(1000);
    expect(parseTraffic("2M+")).toBe(2_000_000);
    expect(parseTraffic("20K+")).toBe(20_000);
    expect(parseTraffic("1.000+")).toBe(1000);
    expect(parseTraffic("muitos")).toBeNull();
  });
  it("itens antigos que abriam o XML viram busca pelo título", () => {
    expect(fixTrendsUrl("https://trends.google.com/trending/rss?geo=BR", "copa do mundo")).toBe("https://www.google.com/search?q=copa%20do%20mundo");
    expect(fixTrendsUrl("https://portal.com/a", "x")).toBe("https://portal.com/a");
  });
});

describe("Hacker News", () => {
  it("lê comentários (ou pontos) da descrição", () => {
    expect(parseHnScore("<p>Points: 120</p><p># Comments: 45</p>")).toBe(45);
    expect(parseHnScore("<p>Points: 120</p>")).toBe(120);
    expect(parseHnScore("<p>nada</p>")).toBeNull();
  });
});

describe("metricLabel", () => {
  it("escreve a medida conforme a fonte", () => {
    expect(metricLabel("Em alta no Google (Brasil)", 200)).toBe("200+ buscas");
    expect(metricLabel("Em alta no Google (Brasil)", 1000)).toBe("1 mil+ buscas");
    expect(metricLabel("Em alta no Google (EUA)", 2_000_000)).toBe("2 mi+ buscas");
    expect(metricLabel("Wikipédia: mais lidos do dia", 11790)).toBe("11.790 leituras");
    expect(metricLabel("Em alta no Mastodon", 392)).toBe("392 posts");
    expect(metricLabel("Em alta no Bluesky", 1)).toBe("1 post");
    expect(metricLabel("Hacker News (melhores)", 45)).toBe("45 comentários");
    expect(metricLabel("Outra", 3)).toBe("3 pontos");
    expect(metricLabel("Em alta no Google (Brasil)", null)).toBeNull();
    expect(metricLabel("Em alta no Google (Brasil)", 0)).toBeNull();
  });
});

const it_ = (id: string, sourceId: string, score: number | null, lang: "pt" | "en" | null = "pt", publishedAt = "2026-12-20T10:00:00Z"): Scored => ({ id, sourceId, score, publishedAt, lang });

describe("ranking dos mais comentados", () => {
  it("compara dentro da própria fonte: o maior de cada fonte esquenta igual, não importa a escala", () => {
    const heat = heatMap([it_("g1", "google", 2_000_000), it_("g2", "google", 200), it_("w1", "wiki", 40_000), it_("w2", "wiki", 900)]);
    expect(heat.get("g1")).toBe(1);
    expect(heat.get("w1")).toBe(1);
    expect(heat.get("g2")!).toBeLessThan(0.5);
    expect(heat.get("w2")!).toBeLessThan(0.5);
  });
  it("item sem medida fica frio", () => {
    expect(heatMap([it_("a", "s", null), it_("b", "s", 10)]).get("a")).toBe(0);
  });
  it("top 10: no máximo 10, no máximo 4 por fonte, português na frente e só com medida", () => {
    const items: Scored[] = [
      ...Array.from({ length: 8 }, (_, n) => it_(`g${n}`, "google", 1000 - n * 100, "pt")),
      ...Array.from({ length: 8 }, (_, n) => it_(`m${n}`, "masto", 500 - n * 10, "en")),
      it_("sem", "x", null, "pt"),
    ];
    const heat = heatMap(items);
    const top = topCommented(items, heat);
    expect(top.length).toBe(8);
    expect(top.filter((i) => i.sourceId === "google")).toHaveLength(4);
    expect(top.filter((i) => i.sourceId === "masto")).toHaveLength(4);
    expect(top.some((i) => i.id === "sem")).toBe(false);
    expect(top[0].lang).toBe("pt");
    const more = topCommented([...items, ...Array.from({ length: 8 }, (_, n) => it_(`w${n}`, "wiki", 9000 - n, "pt"))], heatMap([...items, ...Array.from({ length: 8 }, (_, n) => it_(`w${n}`, "wiki", 9000 - n, "pt"))]));
    expect(more).toHaveLength(10);
  });
});

import { abbr, youtubeLabel } from "../community-rank";
import { parseYoutubeMostPopular } from "../ingest/trends";

describe("YouTube em alta", () => {
  const PAYLOAD = {
    items: [
      { id: "aaa", snippet: { title: "Vídeo 1", channelTitle: "Canal A", defaultAudioLanguage: "pt-BR", categoryId: "24" }, statistics: { viewCount: "2500000", commentCount: "12345" } },
      { id: "bbb", snippet: { title: "Sem comentários", channelTitle: "Canal B" }, statistics: { viewCount: "1980000" } },
      { id: "ccc", snippet: { title: "Sem estatísticas" } },
      { snippet: { title: "Sem id" }, statistics: { viewCount: "1" } },
      { id: "ddd", snippet: {}, statistics: {} },
    ],
  };
  const now = new Date("2026-12-21T12:00:00Z");
  it("score é comentário; sem comentário usa visualização; ignora o que não tem id, título ou audiência grande", () => {
    const items = parseYoutubeMostPopular(PAYLOAD, now);
    expect(items.map((i) => i.guid)).toEqual(["ytbr:aaa", "ytbr:bbb"]);
    expect(items[0].score).toBe(12345);
    expect(items[0].url).toBe("https://www.youtube.com/watch?v=aaa");
    expect(items[0].summary).toBe("Canal A · 12 mil comentários · 2,5 mi visualizações");
    expect(items[1].score).toBe(1980000);
    expect(items[1].summary).toBe("Canal B · 2 mi visualizações");
    expect(items[0].publishedAt > items[1].publishedAt).toBe(true);
  });
  it("filtra música, idioma diferente de português, escrita não latina e pouca audiência", () => {
    const big = { viewCount: "5000000", commentCount: "9000" };
    const items = parseYoutubeMostPopular({
      items: [
        { id: "m", snippet: { title: "Clipe", categoryId: "10" }, statistics: big },
        { id: "en", snippet: { title: "English video", defaultAudioLanguage: "en" }, statistics: big },
        { id: "ja", snippet: { title: "『チェンソーマン』ティザー" }, statistics: big },
        { id: "ko", snippet: { title: "댕" }, statistics: big },
        { id: "low", snippet: { title: "Pouca audiência" }, statistics: { viewCount: "474000", commentCount: "12000" } },
        { id: "ok", snippet: { title: "Vídeo bom", defaultAudioLanguage: "pt" }, statistics: big },
        { id: "semidioma", snippet: { title: "Sem idioma informado" }, statistics: big },
      ],
    }, now);
    expect(items.map((i) => i.guid)).toEqual(["ytbr:ok", "ytbr:semidioma"]);
  });
  it("payload vazio ou inválido não quebra", () => {
    expect(parseYoutubeMostPopular(null)).toEqual([]);
    expect(parseYoutubeMostPopular({ items: "x" })).toEqual([]);
  });
  it("rótulos e abreviações", () => {
    expect(abbr(1234)).toBe("1,2 mil");
    expect(abbr(12345)).toBe("12 mil");
    expect(abbr(2_500_000)).toBe("2,5 mi");
    expect(abbr(87)).toBe("87");
    expect(youtubeLabel(1, 1)).toBe("1 comentário · 1 visualização");
    expect(youtubeLabel(null, null)).toBeNull();
  });
  it("sem a chave a fonte falha com mensagem clara", async () => {
    const { fetchTrendFeed } = await import("../ingest/trends");
    const old = process.env.YOUTUBE_API_KEY;
    delete process.env.YOUTUBE_API_KEY;
    await expect(fetchTrendFeed("trend:youtube-br")).rejects.toThrow("YOUTUBE_API_KEY não configurada");
    if (old) process.env.YOUTUBE_API_KEY = old;
  });
});
