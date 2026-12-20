"use client";

import Link from "next/link";
import { useActionState } from "react";
import { useSearchParams } from "next/navigation";
import { signInGuest } from "@/lib/actions";

interface Props {
  mode: "login" | "signup";
  action: (prev: string | null, fd: FormData) => Promise<string | null>;
}

const field = "min-h-11 w-full rounded-xl border border-ln bg-sf px-4 text-tx placeholder:text-mu";

export function AuthForm({ mode, action }: Props) {
  const [message, formAction, pending] = useActionState(action, null);
  const signup = mode === "signup";
  const erro = useSearchParams().get("erro");
  const urlError = erro === "link" ? "Link de confirmação inválido ou expirado." : erro === "sem-conta" ? "A entrada sem conta não está ativada neste projeto." : null;
  return (
    <main className="mx-auto grid min-h-screen w-full max-w-sm content-center gap-6 px-5 py-10">
      <div>
        <div className="flex items-center gap-2.5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icons/icon-192.png" alt="" className="size-9 rounded-xl" />
          <span className="text-xl font-bold tracking-tight">Pulse</span>
        </div>
        <h1 className="mt-6 text-3xl font-semibold tracking-tight">{signup ? "Criar conta" : "Entrar"}</h1>
        <p className="mt-1 text-sm text-mu">
          {signup ? "Vídeos, podcasts e notícias do que importa para você." : "Seu briefing de hoje está esperando."}
        </p>
      </div>
      <form action={formAction} className="grid gap-3">
        {signup && <input name="name" placeholder="Seu nome" autoComplete="name" className={field} />}
        <input name="email" type="email" required placeholder="E-mail" autoComplete="email" className={field} />
        <input
          name="password"
          type="password"
          required
          minLength={signup ? 8 : undefined}
          placeholder={signup ? "Senha (mínimo 8 caracteres)" : "Senha"}
          autoComplete={signup ? "new-password" : "current-password"}
          className={field}
        />
        {(message ?? urlError) && <p role="alert" className="text-sm text-amber-300">{message ?? urlError}</p>}
        <button disabled={pending} className="min-h-11 rounded-full bg-tx px-5 font-semibold text-bg disabled:opacity-60">
          {pending ? "Aguarde…" : signup ? "Criar conta" : "Entrar"}
        </button>
      </form>
      <form action={signInGuest}>
        <button className="min-h-11 w-full rounded-full border border-ln px-5 font-semibold text-tx hover:bg-sf2">Entrar sem conta</button>
      </form>
      <p className="text-sm text-mu">
        {signup ? "Já tem conta? " : "Ainda não tem conta? "}
        <Link href={signup ? "/login" : "/signup"} className="font-semibold text-tx underline">
          {signup ? "Entrar" : "Criar conta"}
        </Link>
      </p>
    </main>
  );
}
