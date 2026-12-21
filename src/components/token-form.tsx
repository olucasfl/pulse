"use client";

import { useActionState } from "react";
import { createApiToken } from "@/lib/actions";

export function TokenForm({ serverUrl }: { serverUrl: string }) {
  const [state, action, pending] = useActionState(createApiToken, null);
  const cursorLink = state?.token
    ? `cursor://anysphere.cursor-deeplink/mcp/install?name=pulse&config=${btoa(JSON.stringify({ url: serverUrl, headers: { Authorization: `Bearer ${state.token}` } }))}`
    : null;
  return (
    <div className="grid gap-3">
      <form action={action} className="flex flex-wrap gap-2">
        <input name="name" placeholder="Nome (ex.: Cursor, Claude Code)" maxLength={60} className="min-h-11 min-w-0 flex-1 rounded-xl border border-ln bg-sf px-4 placeholder:text-mu" />
        <select name="scope" aria-label="Permissão" className="min-h-11 rounded-xl border border-ln bg-bg2 px-3">
          <option value="read">Só ler</option>
          <option value="write">Ler e alterar (salvar, avaliar, preferências)</option>
        </select>
        <button disabled={pending} className="min-h-11 rounded-lg bg-tx px-5 font-semibold text-bg disabled:opacity-60">Gerar acesso</button>
      </form>
      {state?.error && <p role="alert" className="text-sm text-warn">{state.error}</p>}
      {state?.token && (
        <div className="grid gap-2 rounded-xl border border-ac2 bg-sf p-3">
          <p className="text-sm font-semibold">Copie agora: esse código não aparece de novo.</p>
          <code className="break-all rounded-lg bg-bg2 p-2 font-mono text-xs">{state.token}</code>
          {cursorLink && <a href={cursorLink} className="inline-flex min-h-11 items-center justify-center rounded-lg bg-tx px-5 font-semibold text-bg">Conectar ao Cursor</a>}
        </div>
      )}
    </div>
  );
}
