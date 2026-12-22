"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

/** Atualiza a página sozinha enquanto a aba está visível. Pausa quando a aba fica escondida. */
export function LiveRefresh({ everyMs = 120_000 }: { everyMs?: number }) {
  const router = useRouter();
  const [at, setAt] = useState<string | null>(null);

  useEffect(() => {
    const stamp = () => setAt(new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }));
    let last = Date.now();
    stamp();
    const tick = () => {
      if (document.visibilityState !== "visible") return;
      last = Date.now();
      router.refresh();
      stamp();
    };
    const timer = setInterval(tick, everyMs);
    // Voltou para a aba depois de muito tempo: atualiza já, sem esperar o próximo ciclo.
    const onVisible = () => { if (document.visibilityState === "visible" && Date.now() - last > everyMs) tick(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", onVisible); };
  }, [router, everyMs]);

  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5" role="status" title={`Atualiza sozinho a cada ${Math.round(everyMs / 60_000)} min enquanto a aba está aberta`}>
      <span className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[.12em] text-mu"><span className="live-dot" aria-hidden />Ao vivo</span>
      {at && <span className="text-xs text-mu">atualizado às {at}</span>}
      <span className="sr-only">. Atualiza sozinho a cada {Math.round(everyMs / 60_000)} minutos.</span>
    </div>
  );
}
