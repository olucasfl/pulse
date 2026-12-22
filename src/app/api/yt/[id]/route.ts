import type { NextRequest } from "next/server";

export const dynamic = "force-dynamic";

/**
 * Página mínima que embute o player do YouTube e repassa as mensagens dele.
 * A janela flutuante (Document Picture-in-Picture) não tem endereço de origem e o YouTube
 * responde "erro 153" a um iframe sem origem. Carregando esta página (do próprio site) dentro dela,
 * o YouTube recebe uma origem https de verdade. As mensagens de controle e de estado passam por aqui.
 * Quem manda os comandos é a janela principal (não a janelinha que contém este iframe), então aceitamos qualquer
 * mensagem da mesma origem, e só dela.
 */
export async function GET(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!/^[A-Za-z0-9_-]{6,20}$/.test(id)) return new Response("id inválido", { status: 400 });
  const startRaw = Number(request.nextUrl.searchParams.get("start") ?? "0");
  const start = Number.isFinite(startRaw) && startRaw > 0 ? Math.min(Math.floor(startRaw), 86_400) : 0;
  const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="strict-origin-when-cross-origin"><title>Vídeo</title><style>html,body{margin:0;height:100%;background:#000}iframe{display:block;width:100%;height:100%;border:0}</style></head><body><iframe id="yt" title="Vídeo" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe><script>
(function(){
  var yt=document.getElementById("yt");
  yt.src="https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&playsinline=1&enablejsapi=1&controls=0&disablekb=1&fs=0&iv_load_policy=3&start=${start}&origin="+encodeURIComponent(location.origin);
  yt.addEventListener("load",function(){yt.contentWindow.postMessage(JSON.stringify({event:"listening",id:1,channel:"widget"}),"*");});
  window.addEventListener("message",function(e){
    if(e.source===yt.contentWindow){ if(window.parent!==window) window.parent.postMessage(e.data,location.origin); }
    else if(e.origin===location.origin&&typeof e.data==="string"){ yt.contentWindow.postMessage(e.data,"*"); }
  });
})();
</script></body></html>`;
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "referrer-policy": "strict-origin-when-cross-origin" } });
}
