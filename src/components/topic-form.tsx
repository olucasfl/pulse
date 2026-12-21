"use client";

import { useActionState } from "react";
import { setTopic } from "@/lib/actions";

export function TopicForm() {
  const [error, action, pending] = useActionState(setTopic, null);
  return (
    <form action={action} className="grid grid-cols-[minmax(0,1fr)] gap-2">
      <label htmlFor="topic" className="text-sm text-mu">Assunto</label>
      <div className="flex flex-wrap gap-2">
        <input id="topic" name="topic" required minLength={2} maxLength={60} placeholder="ex.: futebol, inteligência artificial" className="input min-w-0 flex-1" />
        <select name="weight" aria-label="Peso do assunto" defaultValue="1" className="input input-auto">
          <option value="2">Muito mais</option>
          <option value="1">Mais</option>
          <option value="-1">Menos</option>
          <option value="-2">Nunca mostrar</option>
        </select>
        <button disabled={pending} className="min-h-11 shrink-0 rounded-lg bg-tx px-5 font-semibold text-bg disabled:opacity-60">{pending ? "Salvando…" : "Salvar"}</button>
      </div>
      {error && <p role="alert" className="text-sm text-warn">{error}</p>}
    </form>
  );
}
