import { describe, expect, it } from "vitest";
import { parseBlueskyTrends, parseMastodonTrends, parseWikipediaMostRead } from "../ingest/trends";
import { interleave } from "../data";

const now = new Date("2026-12-21T12:00:00Z");

describe("parseWikipediaMostRead", () => {
  const json = { mostread: { articles: [
    { title: "Página_principal", views: 999999 },
    { title: "Copa_do_Mundo", displaytitle: "<i>Copa</i> do Mundo", views: 123456, extract: "Torneio de futebol.", thumbnail: { source: "https://upload.wikimedia.org/x.jpg" }, content_urls: { desktop: { page: "https://pt.wikipedia.org/wiki/Copa_do_Mundo" } } },
    { title: "Especial:Busca", views: 5 },
    { title: "Fulano_de_Tal", views: 2000 },
  ] } };
  it("pula páginas internas, limpa o título e mantém a ordem do ranking", () => {
    const r = parseWikipediaMostRead(json, now, "2026-12-21");
    expect(r.map((i) => i.title)).toEqual(["Copa do Mundo", "Fulano de Tal"]);
    expect(r[0].imageUrl).toContain("wikimedia");
    expect(r[0].summary).toContain("leituras");
    expect(r[0].publishedAt > r[1].publishedAt).toBe(true);
    expect(r[1].url).toBe("https://pt.wikipedia.org/wiki/Fulano_de_Tal");
  });
  it("não quebra com resposta vazia ou estranha", () => {
    expect(parseWikipediaMostRead({}, now)).toEqual([]);
    expect(parseWikipediaMostRead(null, now)).toEqual([]);
  });
});

describe("parseBlueskyTrends", () => {
  it("lê o formato trends e o formato topics", () => {
    const a = parseBlueskyTrends({ trends: [{ topic: "copa", displayName: "Copa 2026", link: "/search?q=copa", postCount: 12000 }] }, now);
    expect(a[0].title).toBe("Copa 2026");
    expect(a[0].url).toBe("https://bsky.app/search?q=copa");
    expect(a[0].summary).toContain("posts");
    const b = parseBlueskyTrends({ topics: [{ topic: "IA", link: "https://bsky.app/search?q=IA" }] }, now);
    expect(b[0].title).toBe("IA");
    expect(b[0].url).toBe("https://bsky.app/search?q=IA");
  });
  it("ignora itens sem título", () => expect(parseBlueskyTrends({ trends: [{}] }, now)).toEqual([]));
});

describe("parseMastodonTrends", () => {
  it("vira hashtag com o resumo de uso", () => {
    const r = parseMastodonTrends([{ name: "linux", url: "https://mastodon.social/tags/linux", history: [{ day: "1", uses: "300", accounts: "120" }] }], now);
    expect(r[0].title).toBe("#linux");
    expect(r[0].summary).toContain("120");
  });
  it("ignora entradas inválidas", () => expect(parseMastodonTrends([{ name: "x" }, "a"], now)).toEqual([]));
});

describe("interleave", () => {
  it("alterna entre fontes e respeita o total", () => {
    expect(interleave([["a1", "a2", "a3"], ["b1"], ["c1", "c2"]], 5)).toEqual(["a1", "b1", "c1", "a2", "c2"]);
    expect(interleave([["a1", "a2"], ["b1", "b2"]], 3)).toEqual(["a1", "b1", "a2"]);
    expect(interleave([], 5)).toEqual([]);
  });
});

import { parseFeed } from "../ingest/rss";
describe("YouTube: Shorts ficam de fora", () => {
  const entry = (id: string, kind: "watch" | "shorts") =>
    `<entry><id>yt:video:${id}</id><yt:videoId>${id}</yt:videoId><title>Vídeo ${id}</title><link rel="alternate" href="https://www.youtube.com/${kind === "shorts" ? "shorts/" + id : "watch?v=" + id}"/><published>2026-12-20T10:00:00+00:00</published><media:group><media:description>d</media:description></media:group></entry>`;
  const xml = `<feed xmlns="http://www.w3.org/2005/Atom" xmlns:yt="http://www.youtube.com/xml/schemas/2015" xmlns:media="http://search.yahoo.com/mrss/"><title>Canal</title><link rel="alternate" href="https://www.youtube.com/channel/UCx"/>${entry("aaa", "watch")}${entry("bbb", "shorts")}${entry("ccc", "watch")}</feed>`;
  it("remove o que tem link /shorts/ e lembra os ids", () => {
    const f = parseFeed(xml);
    expect(f.items.map((i) => i.embedId)).toEqual(["aaa", "ccc"]);
    expect(f.shorts).toEqual(["bbb"]);
  });
});
