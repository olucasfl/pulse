"use client";

import { useActionState } from "react";
import { addSource } from "@/lib/actions";

export function AddSourceForm() {
  const [error, action, pending] = useActionState(addSource, null);
  return (
    <form action={action} className="grid grid-cols-[minmax(0,1fr)] gap-2">
      <label htmlFor="url" className="text-sm text-mu">Canal do YouTube (endereço ou @nome), feed RSS de site ou podcast</label>
      <div className="flex gap-2">
        <input id="url" name="url" required placeholder="https://… ou @canal" className="min-h-11 min-w-0 flex-1 rounded-xl border border-ln bg-sf px-4 placeholder:text-mu" />
        <button disabled={pending} className="min-h-11 shrink-0 rounded-full bg-tx px-5 font-semibold text-bg disabled:opacity-60">{pending ? "Adicionando…" : "Adicionar"}</button>
      </div>
      {error && <p role="alert" className="text-sm text-amber-300">{error}</p>}
    </form>
  );
}
