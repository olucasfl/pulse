import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getEntry, getRelated } from "@/lib/related";
import { limited } from "@/lib/ratelimit";
import { readEntry, type ReadResult } from "@/lib/read-url";

export const dynamic = "force-dynamic";

/** Texto extraído só para a pessoa logada e só na memória (10 min): não vai para o banco. */
const cache = new Map<string, { at: number; value: ViewText }>();
const TTL = 10 * 60_000;

export interface ViewText {
  ok: boolean;
  titulo: string | null;
  site: string | null;
  autor: string | null;
  data: string | null;
  tipo: ReadResult["tipo"];
  texto: string;
  truncado: boolean;
  aviso: string | null;
  urlFinal: string;
}

/** ?part=related (parecidos e da mesma fonte) ou ?part=text (matéria, descrição ou notas do episódio). */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const part = new URL(req.url).searchParams.get("part") === "text" ? "text" : "related";
  const db = await createClient();
  const { data } = await db.auth.getUser();
  if (!data.user) return NextResponse.json({ error: "login" }, { status: 401 });
  const userId = data.user.id;
  const headers = { "Cache-Control": "private, no-store" };

  const entry = await getEntry(db, userId, id);
  if (!entry) return NextResponse.json({ error: "não encontrado" }, { status: 404, headers });

  if (part === "related") return NextResponse.json(await getRelated(db, userId, entry), { headers });

  const hit = cache.get(id);
  if (hit && Date.now() - hit.at < TTL) return NextResponse.json(hit.value, { headers });
  if (limited(`view-text:${userId}`, 40)) return NextResponse.json({ error: "devagar" }, { status: 429, headers });
  let value: ViewText;
  try {
    const r = await readEntry(entry, { maxChars: entry.kind === "news" ? 30_000 : 8_000 });
    value = { ok: !r.aviso || r.texto.length > (entry.summary?.length ?? 0), titulo: r.titulo, site: r.site, autor: r.autor, data: r.data, tipo: r.tipo, texto: r.texto, truncado: r.truncado, aviso: r.aviso ?? null, urlFinal: r.url_final };
  } catch {
    value = { ok: false, titulo: entry.title, site: entry.sourceTitle, autor: null, data: entry.publishedAt, tipo: "pagina", texto: entry.summary ?? "", truncado: false, aviso: "Não consegui abrir a página.", urlFinal: entry.url };
  }
  if (cache.size > 200) cache.clear();
  cache.set(id, { at: Date.now(), value });
  return NextResponse.json(value, { headers });
}
