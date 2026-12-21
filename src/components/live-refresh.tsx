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
    <p className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[.12em] text-mu" role="status">
      <span className="live-dot" aria-hidden />
      Ao vivo{at ? <span className="normal-case tracking-normal"> · atualizado às {at}, renova sozinho a cada {Math.round(everyMs / 60_000)} min</span> : null}
    </p>
  );
}
