// Servidor de fixtures: feeds RSS/Atom, imagens, áudio e uma API de Telegram de mentira.
const http = require("node:http");

function wav(seconds = 6) {
  const rate = 8000, n = rate * seconds, buf = Buffer.alloc(44 + n);
  buf.write("RIFF", 0); buf.writeUInt32LE(36 + n, 4); buf.write("WAVEfmt ", 8); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(rate, 24); buf.writeUInt32LE(rate, 28); buf.writeUInt16LE(1, 32); buf.writeUInt16LE(8, 34); buf.write("data", 36); buf.writeUInt32LE(n, 40);
  for (let i = 0; i < n; i++) buf[44 + i] = 128 + Math.round(30 * Math.sin(i / 6));
  return buf;
}
const svg = (c) => `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"><rect width="640" height="360" fill="${c}"/></svg>`;

function start(port) {
  const base = `http://localhost:${port}`;
  const now = Date.now();
  const d = (h) => new Date(now - h * 3600_000).toUTCString();
  const iso = (h) => new Date(now - h * 3600_000).toISOString();
  const news = `<?xml version="1.0"?><rss version="2.0" xmlns:media="http://search.yahoo.com/mrss/"><channel><title>Portal Fixture</title><link>${base}</link>
${[1, 2, 3, 4, 5, 6].map((i) => `<item><title>Notícia ${i}: o que mudou hoje</title><link>${base}/materia/${i}</link><guid>n${i}</guid><description>Resumo da notícia ${i} com &lt;b&gt;html&lt;/b&gt;.</description><pubDate>${d(i)}</pubDate>${i % 2 ? `<media:thumbnail url="${base}/img/${i}.svg"/>` : ""}</item>`).join("")}
</channel></rss>`;
  const pod = `<?xml version="1.0"?><rss version="2.0" xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd"><channel><title>Podcast Fixture</title><link>${base}</link>
${[1, 2, 3].map((i) => `<item><title>Episódio ${i}</title><link>${base}/ep/${i}</link><guid>p${i}</guid><description>Episódio ${i} do podcast.</description><enclosure url="${base}/audio/${i}.wav" type="audio/wav" length="1"/><itunes:duration>0:06</itunes:duration><pubDate>${d(i + 1)}</pubDate></item>`).join("")}
</channel></rss>`;
  const yt = `<?xml version="1.0"?><feed xmlns:yt="http://www.youtube.com/xml/schemas/2015" xmlns:media="http://search.yahoo.com/mrss/" xmlns="http://www.w3.org/2005/Atom"><title>Canal Fixture</title><link rel="alternate" href="https://www.youtube.com/channel/UCaaaaaaaaaaaaaaaaaaaaaa"/>
${[1, 2, 3].map((i) => `<entry><id>yt:video:vid${i}</id><yt:videoId>vid${i}</yt:videoId><title>Vídeo ${i} do canal</title><link rel="alternate" href="https://www.youtube.com/watch?v=vid${i}"/><published>${iso(i + 2)}</published><media:group><media:thumbnail url="${base}/img/v${i}.svg"/><media:description>Descrição do vídeo ${i}</media:description></media:group></entry>`).join("")}
</feed>`;
  const comm = `<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom" xmlns:media="http://search.yahoo.com/mrss/"><title>r/fixture</title><link rel="alternate" href="${base}/r/fixture"/>
${[1, 2, 3].map((i) => `<entry><id>t3_c${i}</id><title>Discussão ${i}: o que vocês acham?</title><link href="${base}/r/fixture/comments/c${i}"/><updated>${iso(i)}</updated><author><name>/u/pessoa${i}</name></author><content type="html">&lt;p&gt;submitted by &lt;a href="x"&gt;/u/pessoa${i}&lt;/a&gt; &lt;span&gt;&lt;a href="y"&gt;[link]&lt;/a&gt;&lt;/span&gt; &lt;span&gt;&lt;a href="z"&gt;[comments]&lt;/a&gt;&lt;/span&gt;&lt;/p&gt;</content></entry>`).join("")}
</feed>`;
  const trends = `<?xml version="1.0"?><rss version="2.0" xmlns:ht="https://trends.google.com/trending/rss"><channel><title>Google Trends Fixture</title><link>${base}/feeds/trends.xml</link>
<item><title>assunto quente</title><ht:approx_traffic>200+</ht:approx_traffic><link>${base}/feeds/trends.xml</link><pubDate>${d(1)}</pubDate><ht:news_item><ht:news_item_title>Notícia sobre o assunto quente</ht:news_item_title><ht:news_item_url>${base}/materia/1</ht:news_item_url><ht:news_item_source>Portal Fixture</ht:news_item_source></ht:news_item></item>
<item><title>assunto sem noticia</title><ht:approx_traffic>1000+</ht:approx_traffic><link>${base}/feeds/trends.xml</link><pubDate>${d(2)}</pubDate></item>
<item><title>assunto morno</title><ht:approx_traffic>50+</ht:approx_traffic><link>${base}/feeds/trends.xml</link><pubDate>${d(3)}</pubDate></item>
</channel></rss>`;
  const html = `<html><head><link rel="alternate" type="application/rss+xml" href="${base}/feeds/news.xml"></head><body>site com feed</body></html>`;

  const telegram = { messages: [], callbacks: [] };
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, base);
    const send = (type, body, status = 200) => { res.writeHead(status, { "content-type": type }); res.end(body); };
    if (u.pathname === "/feeds/news.xml") return send("application/rss+xml", news);
    if (u.pathname === "/feeds/pod.xml") return send("application/rss+xml", pod);
    if (u.pathname === "/feeds/yt.xml") return send("application/atom+xml", yt);
    if (u.pathname === "/feeds/comm.xml") return send("application/atom+xml", comm);
    if (u.pathname === "/feeds/trends.xml") return send("application/rss+xml", trends);
    if (u.pathname === "/site") return send("text/html", html);
    { const m = /^\/materia\/(\d+)$/.exec(u.pathname); if (m) return send("text/html", `<html><head><meta property="og:image" content="/img/og${m[1]}.svg"><title>Matéria ${m[1]}</title></head><body><nav><a href="/">Início</a></nav><article><h1>Matéria ${m[1]}</h1>${[1, 2, 3, 4].map((k) => `<p>Parágrafo ${k} da matéria ${m[1]}: texto completo que só existe na página, não no resumo do feed, com bastante conteúdo para a leitura.</p>`).join("")}</article><footer>Todos os direitos reservados</footer></body></html>`); }
    if (u.pathname === "/paywall") return send("text/html", `<html><head><title>Exclusivo</title></head><body><article><p>Início aberto da reportagem exclusiva.</p><p>Assine para continuar lendo este conteúdo exclusivo para assinantes.</p></article></body></html>`);
    if (u.pathname === "/feeds/broken.xml") return send("text/html", "<html>não é feed</html>");
    if (u.pathname.startsWith("/img/")) return send("image/svg+xml", svg("#" + ((u.pathname.length * 99991) % 0xffffff).toString(16).padStart(6, "0")));
    if (u.pathname.startsWith("/audio/")) {
      const buf = wav(6);
      const range = req.headers.range && /bytes=(\d*)-(\d*)/.exec(req.headers.range);
      if (range) {
        const s = range[1] ? +range[1] : 0, e = range[2] ? Math.min(+range[2], buf.length - 1) : buf.length - 1;
        res.writeHead(206, { "content-type": "audio/wav", "content-range": `bytes ${s}-${e}/${buf.length}`, "content-length": e - s + 1, "accept-ranges": "bytes", "access-control-allow-origin": "*" });
        return res.end(buf.subarray(s, e + 1));
      }
      res.writeHead(200, { "content-type": "audio/wav", "content-length": buf.length, "accept-ranges": "bytes", "access-control-allow-origin": "*" });
      return res.end(buf);
    }
    // API do Telegram de mentira
    const m = /^\/bot[^/]+\/(\w+)$/.exec(u.pathname);
    if (m) {
      let body = "";
      req.on("data", (c) => (body += c));
      return req.on("end", () => {
        const data = body ? JSON.parse(body) : {};
        if (m[1] === "sendMessage") telegram.messages.push(data);
        if (m[1] === "answerCallbackQuery") telegram.callbacks.push(data);
        send("application/json", JSON.stringify({ ok: true, result: {} }));
      });
    }
    if (u.pathname === "/__telegram") return send("application/json", JSON.stringify(telegram));
    send("text/plain", "not found", 404);
  });
  return new Promise((r) => server.listen(port, () => r({ server, base, telegram })));
}
module.exports = { start };
if (require.main === module) start(Number(process.env.PORT || 4010)).then(({ base }) => console.log("fixtures em", base));
