"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { refreshNow } from "@/lib/actions";

/** Modo local: busca as fontes agora. Com `auto`, faz isso uma vez ao abrir (primeiro uso). */
export function RefreshButton({ auto = false, className = "btn-ghost" }: { auto?: boolean; className?: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const started = useRef(false);

  const run = () =>
    start(async () => {
      setMsg(await refreshNow());
      router.refresh();
    });

  useEffect(() => {
    if (auto && !started.current) {
      started.current = true;
      run();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="grid justify-items-center gap-2">
      <button type="button" onClick={run} disabled={pending} className={className}>{pending ? "Buscando conteúdo…" : "Atualizar agora"}</button>
      {msg && <p role="status" className="text-sm text-mu">{msg}</p>}
    </div>
  );
}
