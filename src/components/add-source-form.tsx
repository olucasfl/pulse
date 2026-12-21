"use client";

import { useActionState } from "react";
import { addSource } from "@/lib/actions";

export function AddSourceForm() {
  const [error, action, pending] = useActionState(addSource, null);
  return (
    <form action={action} className="grid grid-cols-[minmax(0,1fr)] gap-3">
      <label htmlFor="url" className="sr-only">Endereço da fonte</label>
      <div className="flex gap-2 rounded-full border border-ln bg-sf p-1.5 pl-5 transition-shadow focus-within:border-tx focus-within:shadow-[0_0_0_3px_color-mix(in_oklab,var(--ac)_30%,transparent)]">
        <input id="url" name="url" required placeholder="Link, @canal ou r/assunto" className="min-w-0 flex-1 bg-transparent placeholder:text-mu focus:outline-none" />
        <button disabled={pending} className="btn-primary shrink-0 disabled:opacity-60">{pending ? "Adicionando…" : "Adicionar"}</button>
      </div>
      <p className="px-2 text-sm text-mu">Aceita canal do YouTube, feed RSS, site com feed, subreddit (r/brasil), perfil do Bluesky ou Mastodon (@usuario@instancia).</p>
      <details className="group px-2">
        <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1.5 text-sm font-semibold marker:hidden [&::-webkit-details-marker]:hidden">
          Mais opções
          <svg className="transition-transform duration-300 group-open:rotate-180" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M6 9l6 6 6-6" /></svg>
        </summary>
        <div className="mt-2 grid gap-3 rounded-2xl border border-ln bg-sf p-4">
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
          <p className="text-sm text-mu">X (Twitter) não tem feed público e gratuito. Se você tiver um RSSHub ou Nitter próprio, cole o endereço do feed dele e escolha &quot;Comunidade&quot;.</p>
        </div>
      </details>
      {error && <p role="alert" className="px-2 text-sm text-warn">{error}</p>}
    </form>
  );
}
