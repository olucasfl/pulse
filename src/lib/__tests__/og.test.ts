import { describe, expect, it } from "vitest";
import { decodeGoogleNewsUrl, parseBatchexecute, pickOgImage } from "../ingest/og";

describe("capa das notícias (og:image)", () => {
  it("lê og:image em qualquer ordem de atributos e resolve caminho relativo", () => {
    expect(pickOgImage('<head><meta property="og:image" content="https://x.com/a.jpg"></head>', "https://x.com/n")).toBe("https://x.com/a.jpg");
    expect(pickOgImage("<meta content='/img/c.png' property='og:image'>", "https://site.com/materia/1")).toBe("https://site.com/img/c.png");
    expect(pickOgImage('<meta name="twitter:image" content="https://t.co/i.jpg?a=1&amp;b=2">', "https://x.com")).toBe("https://t.co/i.jpg?a=1&b=2");
  });
  it("prefere og:image ao twitter:image e ignora o que não é http", () => {
    const html = '<meta name="twitter:image" content="https://t/1.jpg"><meta property="og:image" content="https://o/2.jpg">';
    expect(pickOgImage(html, "https://x")).toBe("https://o/2.jpg");
    expect(pickOgImage('<meta property="og:image" content="data:image/png;base64,AAAA">', "https://x")).toBeNull();
    expect(pickOgImage("<html><head></head></html>", "https://x")).toBeNull();
  });
  it("Google Notícias: formato antigo revela o endereço real, o novo não", () => {
    const real = "https://g1.globo.com/mundo/noticia/2026/12/20/exemplo.ghtml";
    const id = Buffer.from("\x08\x13\x22" + String.fromCharCode(real.length) + real + "\xd2\x01\x00", "latin1").toString("base64url");
    expect(decodeGoogleNewsUrl(`https://news.google.com/rss/articles/${id}?oc=5`)).toBe(real);
    expect(decodeGoogleNewsUrl("https://news.google.com/rss/articles/AU_yqLabcdefghijklmnop")).toBeNull();
    expect(decodeGoogleNewsUrl("https://g1.globo.com/x")).toBeNull();
  });
  it("lê a resposta do Google (batchexecute) e recusa lixo", () => {
    const inner = JSON.stringify(["garturlres", "https://www.cnnbrasil.com.br/economia/x/", 1]);
    const body = JSON.stringify([["wrb.fr", "Fbv4je", inner, null, null, null, "generic"]]);
    expect(parseBatchexecute(`)]}'\n\n${body}\n`)).toBe("https://www.cnnbrasil.com.br/economia/x/");
    expect(parseBatchexecute("<html>429</html>")).toBeNull();
    expect(parseBatchexecute(`)]}'\n\n${JSON.stringify([["wrb.fr", "Fbv4je", JSON.stringify(["x", "nao-e-url"])]])}`)).toBeNull();
  });
});
