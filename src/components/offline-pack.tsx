"use client";

import { useState } from "react";
import { prepareOfflinePack, type PackResult } from "@/lib/offline";
import type { FeedEntry } from "@/lib/types";

export function OfflinePack({ items }: { items: FeedEntry[] }) {
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<[number, number]>([0, 0]);
  const [result, setResult] = useState<PackResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run() {
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      setResult(await prepareOfflinePack(items, (d, t) => setProgress([d, t])));
    } catch {
      setError("Não foi possível preparar. Verifique a conexão e tente de novo.");
    } finally {
      setBusy(false);
    }
  }

  const mb = result ? Math.max(0.1, result.bytes / 1_048_576).toFixed(1) : null;
  return (
    <section className="mt-5 rounded-2xl border border-ln bg-sf p-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-48 flex-1">
          <h2 className="font-semibold">Preparar para voo</h2>
          <p className="text-sm text-mu">Guarda no aparelho suas páginas e os podcasts salvos, para usar sem internet.</p>
        </div>
        <button onClick={run} disabled={busy} className="min-h-11 rounded-full bg-tx px-5 font-semibold text-bg disabled:opacity-60">
          {busy ? `Guardando ${progress[0]}/${progress[1]}…` : "Preparar"}
        </button>
      </div>
      {error && <p role="alert" className="mt-3 text-sm text-amber-300">{error}</p>}
      {result && (
        <p role="status" className="mt-3 text-sm text-mu">
          {result.pages} páginas guardadas.
          {result.audioTotal > 0 && ` ${result.audioOk} de ${result.audioTotal} podcasts baixados (${mb} MB).`}
          {result.audioOk < result.audioTotal && " Alguns podcasts não permitem download pelo navegador; para esses, abra no app da fonte."}
        </p>
      )}
    </section>
  );
}
