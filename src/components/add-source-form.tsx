"use client";

import { useActionState } from "react";
import { addSource } from "@/lib/actions";

export function AddSourceForm() {
  const [error, action, pending] = useActionState(addSource, null);
  return (
    <form action={action} className="grid grid-cols-[minmax(0,1fr)] gap-2">
      <label htmlFor="url" className="text-sm text-mu">Canal do YouTube (endereço ou @nome), feed RSS, site com feed, subreddit (r/brasil), perfil do Bluesky (@nome.bsky.social) ou Mastodon (@usuario@instancia)</label>
      <div className="flex gap-2">
        <input id="url" name="url" required placeholder="https://… ou @canal" className="min-h-11 min-w-0 flex-1 rounded-xl border border-ln bg-sf px-4 placeholder:text-mu" />
        <button disabled={pending} className="min-h-11 shrink-0 rounded-lg bg-tx px-5 font-semibold text-bg disabled:opacity-60">{pending ? "Adicionando…" : "Adicionar"}</button>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor="kind" className="text-sm text-mu">Tipo</label>
        <select id="kind" name="kind" defaultValue="" className="input input-auto">
          <option value="">Detectar sozinho</option>
          <option value="news">Notícias</option>
          <option value="community">Comunidade</option>
          <option value="video">Vídeos</option>
          <option value="podcast">Podcast</option>
        </select>
      </div>
      <p className="text-sm text-mu">X (Twitter) não tem feed público e gratuito. Se você tiver um RSSHub ou Nitter próprio, cole o endereço do feed dele aqui e escolha &quot;Comunidade&quot;.</p>
      {error && <p role="alert" className="text-sm text-warn">{error}</p>}
    </form>
  );
}
