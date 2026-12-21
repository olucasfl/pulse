"use client";

import { Logo } from "@/components/logo";
import Link from "next/link";
import { useActionState } from "react";
import { useSearchParams } from "next/navigation";
import { signInGuest } from "@/lib/actions";

interface Props {
  mode: "login" | "signup";
  action: (prev: string | null, fd: FormData) => Promise<string | null>;
}

const label = "mb-1.5 block text-sm font-semibold";

const POINTS = [
  ["Vídeos", "Canais do YouTube que você acompanha, direto no player."],
  ["Podcasts", "Episódios com o progresso salvo e modo avião."],
  ["Notícias", "Sites e feeds públicos, sem conectar conta nenhuma."],
] as const;

export function AuthForm({ mode, action }: Props) {
  const [message, formAction, pending] = useActionState(action, null);
  const signup = mode === "signup";
  const params = useSearchParams();
  const erro = params.get("erro");
  const next = params.get("next");
  const nextQs = next ? `?next=${encodeURIComponent(next)}` : "";
  const hiddenNext = next ? <input type="hidden" name="next" value={next} /> : null;
  const urlError = erro === "link" ? "Link de confirmação inválido ou expirado." : erro === "sem-conta" ? "A entrada sem conta não está ativada neste projeto." : null;
  const error = message ?? urlError;

  return (
    <div className="grid min-h-screen lg:grid-cols-[1.1fr_1fr]">
      {/* Painel de marca: palco escuro nos dois temas, com o produto em camadas */}
      <aside className="stage auth-brand relative flex flex-col justify-between gap-8 overflow-hidden px-6 py-6 sm:px-10 lg:px-14 lg:py-12">
        <Logo className="relative z-10 text-xl" dot="#ff7358" />
        <div className="relative z-10">
          <p className="eyebrow mb-4 hidden sm:block">Briefing diário</p>
          <h2 className="max-w-lg text-balance text-3xl font-bold leading-[1.04] tracking-tight sm:text-5xl lg:text-6xl">Tudo o que importa, num só lugar.</h2>
          <p className="mt-4 hidden max-w-md text-lg text-mu sm:block">Vídeos, podcasts e notícias de fontes públicas, em um briefing diário feito para você.</p>
        </div>

        <div className="auth-preview relative z-10 hidden lg:block" aria-hidden>
          <div className="auth-card auth-card-a surface">
            <span className="tag k-video">Vídeo</span>
            <p className="mt-3 text-lg font-bold leading-tight">A entrevista que todo mundo comentou hoje</p>
            <p className="mt-1 text-xs text-mu">Canal que você acompanha · 38 min</p>
            <span className="mt-4 block h-1 rounded-full bg-ln"><i className="block h-1 w-2/5 rounded-full bg-ac" /></span>
          </div>
          <div className="auth-card auth-card-b surface">
            <span className="tag k-podcast">Podcast</span>
            <p className="mt-3 font-bold leading-tight">Episódio novo, com o seu progresso salvo</p>
            <p className="mt-1 text-xs text-mu">Retoma de onde parou</p>
          </div>
          <div className="auth-card auth-card-c surface">
            <span className="tag k-news">Notícia</span>
            <p className="mt-3 font-bold leading-tight">O que mudou no assunto que você segue</p>
            <p className="mt-1 text-xs text-mu">Há 2 horas</p>
          </div>
        </div>

        <ul className="relative z-10 hidden gap-0 border-t border-ln lg:grid">
          {POINTS.map(([title, text], i) => (
            <li key={title} className="grid grid-cols-[2.5rem_6rem_1fr] items-baseline gap-2 border-b border-ln py-3">
              <span className="font-mono text-xs text-ac">0{i + 1}</span>
              <span className="font-semibold">{title}</span>
              <span className="text-sm text-mu">{text}</span>
            </li>
          ))}
        </ul>
      </aside>

      <main className="auth-main grid content-center px-5 py-8 sm:px-10 sm:py-10">
        <div className="auth-panel surface mx-auto grid w-full max-w-md gap-6 p-6 sm:p-8">
          <nav aria-label="Acesso" className="seg auth-seg grid grid-cols-2">
            {signup ? (
              <><Link href={`/login${nextQs}`} className="">Já tenho conta</Link><span aria-current="page" className="on">Nova conta</span></>
            ) : (
              <><span aria-current="page" className="on">Tenho conta</span><Link href={`/signup${nextQs}`} className="">Nova conta</Link></>
            )}
          </nav>
          <div>
            <h1 className="text-3xl font-bold">{signup ? "Criar conta" : "Entrar"}</h1>
            <p className="mt-1.5 text-mu">{signup ? "Leva menos de um minuto." : "Seu briefing de hoje está esperando."}</p>
          </div>

          <form action={formAction} className="grid gap-4">
            {hiddenNext}
            {signup && (
              <div>
                <label htmlFor="name" className={label}>Nome <span className="font-normal text-mu">(opcional)</span></label>
                <input id="name" name="name" autoComplete="name" className="input" />
              </div>
            )}
            <div>
              <label htmlFor="email" className={label}>E-mail</label>
              <input id="email" name="email" type="email" required autoComplete="email" placeholder="voce@exemplo.com" className="input" />
            </div>
            <div>
              <label htmlFor="password" className={label}>Senha</label>
              <input
                id="password"
                name="password"
                type="password"
                required
                minLength={signup ? 8 : undefined}
                autoComplete={signup ? "new-password" : "current-password"}
                aria-describedby={signup ? "pw-hint" : undefined}
                className="input"
              />
              {signup && <p id="pw-hint" className="mt-1.5 text-sm text-mu">Mínimo de 8 caracteres.</p>}
            </div>
            {error && <p role="alert" className="rounded-lg border border-warn px-3 py-2 text-sm text-warn">{error}</p>}
            <button disabled={pending} className="btn-primary w-full disabled:opacity-60">
              {pending ? "Aguarde…" : signup ? "Criar conta" : "Entrar"}
            </button>
          </form>

          <div className="flex items-center gap-3 text-sm text-mu" aria-hidden>
            <span className="h-px flex-1 bg-ln" />ou<span className="h-px flex-1 bg-ln" />
          </div>

          <form action={signInGuest} className="grid gap-2">
            {hiddenNext}
            <button className="btn-ghost w-full">Entrar sem conta</button>
            <p className="text-center text-sm text-mu">Dá para criar a conta depois, sem perder o que você salvou.</p>
          </form>

        </div>
      </main>
    </div>
  );
}
