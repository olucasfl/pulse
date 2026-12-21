// Limite por janela de 1 minuto, em memória (vale por instância): freia laço de IA e tentativa de adivinhar segredo.
const hits = new Map<string, { n: number; reset: number }>();

export function limited(key: string, max: number): boolean {
  const now = Date.now();
  const h = hits.get(key);
  if (!h || h.reset < now) {
    if (hits.size > 5000) hits.clear();
    hits.set(key, { n: 1, reset: now + 60_000 });
    return false;
  }
  return ++h.n > max;
}

export const clientIp = (req: Request) => (req.headers.get("x-forwarded-for") ?? "local").split(",")[0].trim();
