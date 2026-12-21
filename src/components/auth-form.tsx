"use client";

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
    <div className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      {/* Painel de marca: sempre em tinta escura, nos dois temas */}
      <aside className="flex flex-col justify-between gap-6 bg-[#17150f] px-6 py-6 lg:gap-10 text-[#f3efe6] sm:px-10 lg:px-14 lg:py-12">
        <div className="flex items-center gap-2.5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icons/icon-192.png" alt="" className="size-9 rounded-lg" />
          <span className="text-xl font-bold tracking-tight">Pulse</span>
        </div>
        <div>
          <h2 className="max-w-md text-balance text-3xl font-bold leading-[1.05] sm:text-5xl lg:text-6xl">Tudo o que importa, num só lugar.</h2>
          <p className="mt-4 hidden max-w-md text-lg text-[#b9b3a3] sm:block">Vídeos, podcasts e notícias de fontes públicas, em um briefing diário feito para você.</p>
        </div>
        <ul className="hidden gap-0 border-t border-[#38342d] lg:grid">
          {POINTS.map(([title, text], i) => (
            <li key={title} className="grid grid-cols-[2.5rem_7rem_1fr] items-baseline gap-2 border-b border-[#38342d] py-4">
              <span className="font-mono text-xs text-[#ff7358]">0{i + 1}</span>
              <span className="font-semibold">{title}</span>
              <span className="text-sm text-[#b9b3a3]">{text}</span>
            </li>
          ))}
        </ul>
      </aside>

      <main className="grid content-center px-6 py-10 sm:px-10">
        <div className="mx-auto grid w-full max-w-sm gap-6">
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

          <p className="text-center text-mu">
            {signup ? "Já tem conta? " : "Ainda não tem conta? "}
            <Link href={`${signup ? "/login" : "/signup"}${nextQs}`} className="font-semibold text-tx underline underline-offset-4">
              {signup ? "Entrar" : "Criar conta"}
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
