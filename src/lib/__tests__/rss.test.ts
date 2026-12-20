import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { parseDuration, parseFeed, stripHtml } from "../ingest/rss";
import { assertPublicHttpUrl } from "../ingest/fetch";
import { toRows } from "../ingest/run";

const NEWS = `<?xml version="1.0"?><rss version="2.0" xmlns:media="http://search.yahoo.com/mrss/"><channel>
<title>Portal Exemplo</title><link>https://exemplo.com</link>
<item><title>Alimentos &amp; preços</title><link>https://exemplo.com/a</link><guid>a-1</guid>
<description><![CDATA[<p>Texto <b>com</b> html</p><img src="https://exemplo.com/i.jpg">]]></description>
<pubDate>Sat, 20 Dec 2026 10:00:00 GMT</pubDate></item>
<item><title>Sem guid</title><link>https://exemplo.com/b</link></item>
</channel></rss>`;

const PODCAST = `<?xml version="1.0"?><rss version="2.0" xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd"><channel>
<title>Podcast X</title><link>https://pod.com</link>
<item><title>Ep 1</title><link>https://pod.com/1</link><guid isPermaLink="false">ep1</guid>
<enclosure url="https://cdn.pod.com/ep1.mp3" type="audio/mpeg" length="1"/><itunes:duration>01:02:03</itunes:duration>
<itunes:image href="https://pod.com/c.jpg"/><pubDate>Fri, 19 Dec 2026 08:00:00 GMT</pubDate></item>
</channel></rss>`;

const YOUTUBE = `<?xml version="1.0"?><feed xmlns:yt="http://www.youtube.com/xml/schemas/2015" xmlns:media="http://search.yahoo.com/mrss/" xmlns="http://www.w3.org/2005/Atom">
<title>Canal Y</title><link rel="alternate" href="https://www.youtube.com/channel/UCxxxxxxxxxxxxxxxxxxxxxx"/>
<entry><id>yt:video:abc123</id><yt:videoId>abc123</yt:videoId><title>Vídeo 1</title>
<link rel="alternate" href="https://www.youtube.com/watch?v=abc123"/><published>2026-12-18T12:00:00+00:00</published>
<media:group><media:thumbnail url="https://i.ytimg.com/vi/abc123/hqdefault.jpg"/><media:description>Descrição do vídeo</media:description></media:group></entry>
</feed>`;

describe("parseFeed", () => {
  it("lê notícia RSS: limpa HTML, pega imagem e usa a URL como guid quando falta", () => {
    const f = parseFeed(NEWS);
    expect(f.kind).toBe("news");
    expect(f.title).toBe("Portal Exemplo");
    expect(f.items[0]).toMatchObject({ guid: "a-1", title: "Alimentos & preços", summary: "Texto com html", imageUrl: "https://exemplo.com/i.jpg" });
    expect(f.items[1].guid).toBe("https://exemplo.com/b");
  });

  it("reconhece podcast pelo áudio e lê duração e capa", () => {
    const f = parseFeed(PODCAST);
    expect(f.kind).toBe("podcast");
    expect(f.items[0]).toMatchObject({ mediaUrl: "https://cdn.pod.com/ep1.mp3", durationSec: 3723, imageUrl: "https://pod.com/c.jpg" });
  });

  it("reconhece feed do YouTube e extrai o id do vídeo", () => {
    const f = parseFeed(YOUTUBE);
    expect(f.kind).toBe("video");
    expect(f.items[0]).toMatchObject({ embedId: "abc123", url: "https://www.youtube.com/watch?v=abc123", imageUrl: "https://i.ytimg.com/vi/abc123/hqdefault.jpg", summary: "Descrição do vídeo" });
  });

  it("rejeita o que não é feed", () => {
    expect(() => parseFeed("<html><body>oi</body></html>")).toThrow();
  });
});

describe("helpers", () => {
  it("parseDuration aceita segundos, mm:ss e hh:mm:ss", () => {
    expect(parseDuration("754")).toBe(754);
    expect(parseDuration("12:34")).toBe(754);
    expect(parseDuration("1:00:00")).toBe(3600);
    expect(parseDuration("abc")).toBeNull();
  });
  it("stripHtml corta com reticências", () => {
    expect(stripHtml("<b>a</b> ".repeat(300), 20).endsWith("…")).toBe(true);
  });
  it("toRows limita e ordena do mais novo para o mais antigo", () => {
    const rows = toRows({ id: "s", kind: "news", feed_url: "u" }, parseFeed(NEWS));
    expect(rows[0].published_at >= rows[1].published_at).toBe(true);
    expect(rows[0]).toMatchObject({ source_id: "s", kind: "news" });
  });
});

describe("assertPublicHttpUrl", () => {
  // Sem Supabase configurado o app roda em modo local e libera endereços internos; aqui testamos o modo de produção.
  beforeAll(() => { vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://x.supabase.co"); vi.stubEnv("PULSE_ALLOW_PRIVATE_URLS", ""); });
  afterAll(() => vi.unstubAllEnvs());
  it.each(["http://localhost/x", "http://127.0.0.1/", "http://192.168.0.5/", "http://10.0.0.1/", "http://169.254.169.254/", "ftp://exemplo.com/", "nao-e-url"])(
    "bloqueia %s",
    (u) => expect(() => assertPublicHttpUrl(u)).toThrow(),
  );
  it("aceita endereço público", () => {
    expect(assertPublicHttpUrl("https://exemplo.com/feed").hostname).toBe("exemplo.com");
  });
});
