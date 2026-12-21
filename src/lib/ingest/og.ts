import { assertPublicHttpUrl, blockedByTestMode } from "./fetch";

const UA = "PulseBot/0.1 (+https://github.com/olucasfl/pulse)";
const MAX_HEAD_BYTES = 200_000;

// --- Google Notícias: os links novos só se abrem perguntando ao próprio Google (frágil, por isso com freio) ---
let googleBlockedUntil = 0;
let googleLast = Promise.resolve();

/** Lê a resposta do batchexecute e devolve o endereço da matéria, ou null. */
export function parseBatchexecute(text: string): string | null {
  try {
    const part = text.split("\n\n")[1];
    const inner = JSON.parse(JSON.parse(part)[0][2]);
    const url = inner[1];
    return typeof url === "string" && /^https?:\/\//.test(url) ? url : null;
  } catch {
    return null;
  }
}

/** Pergunta ao Google a página real de um link novo do Google Notícias. Espaçado e com freio: se ele recusar, para por 10 min. */
export async function resolveGoogleNewsOnline(url: string, timeoutMs = 4_000): Promise<string | null> {
  if (Date.now() < googleBlockedUntil) return null;
  const id = new URL(url).pathname.split("/").pop() ?? "";
  if (!id) return null;
  const turn = googleLast.then(() => new Promise<void>((r) => setTimeout(r, 700)));
  googleLast = turn;
  await turn;
  if (Date.now() < googleBlockedUntil) return null;
  try {
    const page = await fetch(`https://news.google.com/rss/articles/${encodeURIComponent(id)}`, { headers: { "user-agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(timeoutMs) });
    if (page.status === 429) { googleBlockedUntil = Date.now() + 10 * 60_000; return null; }
    const html = await page.text();
    const sg = /data-n-a-sg="([^"]+)"/.exec(html)?.[1];
    const ts = /data-n-a-ts="([^"]+)"/.exec(html)?.[1];
    if (!sg || !ts) return null;
    const inner = JSON.stringify(["garturlreq", [["X", "X", ["X", "X"], null, null, 1, 1, "US:en", null, 1, null, null, null, null, null, 0, 1], "X", "X", 1, [1, 1, 1], 1, 1, null, 0, 0, null, 0], id, Number(ts), sg]);
    const res = await fetch("https://news.google.com/_/DotsSplashUi/data/batchexecute", {
      method: "POST",
      headers: { "user-agent": "Mozilla/5.0", "content-type": "application/x-www-form-urlencoded;charset=UTF-8" },
      body: new URLSearchParams({ "f.req": JSON.stringify([[["Fbv4je", inner, null, "generic"]]]) }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (res.status === 429) { googleBlockedUntil = Date.now() + 10 * 60_000; return null; }
    return parseBatchexecute(await res.text());
  } catch {
    return null;
  }
}

/** Links do Google Notícias do formato antigo carregam o endereço real em base64; os novos não dá para abrir sem chamar o Google. */
export function decodeGoogleNewsUrl(url: string): string | null {
  let u: URL;
  try { u = new URL(url); } catch { return null; }
  if (u.hostname !== "news.google.com") return null;
  const id = u.pathname.split("/").pop() ?? "";
  try {
    const bin = Buffer.from(id.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("latin1");
    const m = /https?:\/\/[\x21-\x7e]+/.exec(bin);
    return m ? m[0].replace(/[^\x21-\x7e].*$/, "") : null;
  } catch {
    return null;
  }
}

const decodeEntities = (s: string) => s.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#0?39;/g, "'");

/** Procura a imagem de capa nas tags <meta> (Open Graph e Twitter Card). */
export function pickOgImage(html: string, base: string): string | null {
  const head = html.slice(0, MAX_HEAD_BYTES);
  const found = new Map<string, string>();
  for (const tag of head.match(/<meta\b[^>]*>/gi) ?? []) {
    const key = /\b(?:property|name)\s*=\s*["']([^"']+)["']/i.exec(tag)?.[1]?.toLowerCase();
    const val = /\bcontent\s*=\s*["']([^"']+)["']/i.exec(tag)?.[1];
    if (key && val && !found.has(key)) found.set(key, decodeEntities(val.trim()));
  }
  const raw = ["og:image:secure_url", "og:image:url", "og:image", "twitter:image", "twitter:image:src"].map((k) => found.get(k)).find(Boolean);
  if (!raw) return null;
  try {
    const abs = new URL(raw, base);
    if (abs.protocol !== "https:" && abs.protocol !== "http:") return null;
    return abs.toString();
  } catch {
    return null;
  }
}

async function readHead(res: Response): Promise<string> {
  if (!res.body) return (await res.text()).slice(0, MAX_HEAD_BYTES);
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let out = "";
  while (out.length < MAX_HEAD_BYTES) {
    const { done, value } = await reader.read();
    if (done) break;
    out += dec.decode(value, { stream: true });
    if (/<\/head>/i.test(out)) break;
  }
  void reader.cancel().catch(() => undefined);
  return out;
}

/** Abre a página da notícia e devolve a imagem de capa, ou null se não achar. Nunca lança erro. */
export async function fetchOgImage(articleUrl: string, timeoutMs = 4_000): Promise<string | null> {
  try {
    let real = decodeGoogleNewsUrl(articleUrl) ?? articleUrl;
    if (new URL(real).hostname === "news.google.com") {
      if (blockedByTestMode(real)) return null;
      real = (await resolveGoogleNewsOnline(real)) ?? ""; // se o Google recusar, fica sem capa
      if (!real) return null;
    }
    assertPublicHttpUrl(real);
    if (blockedByTestMode(real)) return null;
    const res = await fetch(real, { headers: { "user-agent": UA, accept: "text/html" }, signal: AbortSignal.timeout(timeoutMs), redirect: "follow" });
    if (!res.ok || !/html/i.test(res.headers.get("content-type") ?? "html")) return null;
    return pickOgImage(await readHead(res), res.url || real);
  } catch {
    return null;
  }
}

/** Preenche imageUrl das notícias sem capa, poucas por vez e com prazo total. Devolve quantas ganharam capa. */
export async function fillCovers<T extends { url: string; image_url: string | null }>(rows: T[], opts: { max?: number; concurrency?: number; budgetMs?: number } = {}): Promise<number> {
  const { max = 8, concurrency = 4, budgetMs = 6_000 } = opts;
  const queue = rows.filter((r) => !r.image_url).slice(0, max);
  const deadline = Date.now() + budgetMs;
  let filled = 0;
  await Promise.all(
    Array.from({ length: Math.min(concurrency, queue.length) }, async () => {
      for (let r = queue.shift(); r && Date.now() < deadline; r = queue.shift()) {
        const img = await fetchOgImage(r.url, Math.min(4_000, Math.max(500, deadline - Date.now())));
        if (img) { r.image_url = img; filled++; }
      }
    }),
  );
  return filled;
}
