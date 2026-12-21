const UA = "PulseBot/0.1 (+https://github.com/olucasfl/pulse)";

/** Só para os testes de ponta a ponta: com PULSE_ONLY_LOCAL_FEEDS=1 nada fora do próprio computador é baixado. */
export function blockedByTestMode(url: string): boolean {
  if (process.env.PULSE_ONLY_LOCAL_FEEDS !== "1") return false;
  const h = new URL(url).hostname;
  return h !== "localhost" && h !== "127.0.0.1";
}

export async function fetchText(url: string, timeoutMs = 10_000): Promise<string> {
  if (blockedByTestMode(url)) throw new Error("rede externa desligada (modo de teste)");
  const res = await fetch(url, {
    headers: { "user-agent": UA, accept: "application/rss+xml, application/atom+xml, application/xml, text/xml, text/html;q=0.8, */*;q=0.5" },
    signal: AbortSignal.timeout(timeoutMs),
    redirect: "follow",
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} em ${new URL(url).host}`);
  return res.text();
}

/** Bloqueia endereços internos (SSRF) em URLs digitadas pelo usuário. */
export function assertPublicHttpUrl(raw: string): URL {
  // No modo local o servidor roda no seu computador: endereços da rede local são seus, não um risco.
  const allowPrivate = !process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.PULSE_ALLOW_PRIVATE_URLS === "1";
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    throw new Error("Endereço inválido");
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") throw new Error("Use um endereço http ou https");
  const h = u.hostname.toLowerCase();
  const internal =
    h === "localhost" ||
    h.endsWith(".local") ||
    h.endsWith(".internal") ||
    /^(127|10|0)\./.test(h) ||
    /^192\.168\./.test(h) ||
    /^169\.254\./.test(h) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(h) ||
    h === "[::1]" ||
    h.startsWith("[fc") ||
    h.startsWith("[fd");
  if (internal && !allowPrivate) throw new Error("Endereço não permitido");
  return u;
}
