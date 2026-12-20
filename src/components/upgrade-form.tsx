"use client";

import { useActionState } from "react";
import { upgradeAccount } from "@/lib/actions";

export function UpgradeForm() {
  const [msg, action, pending] = useActionState(upgradeAccount, null);
  return (
    <form action={action} className="grid gap-2">
      <input name="email" type="email" required placeholder="E-mail" autoComplete="email" className="min-h-11 rounded-xl border border-ln bg-sf px-4 placeholder:text-mu" />
      <input name="password" type="password" required minLength={8} placeholder="Senha (mínimo 8 caracteres)" autoComplete="new-password" className="min-h-11 rounded-xl border border-ln bg-sf px-4 placeholder:text-mu" />
      {msg && <p role="status" className="text-sm text-amber-300">{msg}</p>}
      <button disabled={pending} className="min-h-11 rounded-full bg-tx px-5 font-semibold text-bg disabled:opacity-60">Criar minha conta</button>
    </form>
  );
}
