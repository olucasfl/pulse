"use client";

import { useState, type ReactNode } from "react";
import { Empty } from "@/components/empty";
import { SourceManager } from "@/components/source-manager";
import type { SourceEntry } from "@/lib/data";

type Tab = "mine" | "catalog" | "suggest" | "add";

/** Fontes em abas: o que está ligado, o catálogo inteiro, sugestões e adicionar a sua. */
export function SourcesTabs({ sources, suggestions, add, suggestionCount }: { sources: SourceEntry[]; suggestions: ReactNode; add: ReactNode; suggestionCount: number }) {
  const [tab, setTab] = useState<Tab>("mine");
  const active = sources.filter((s) => s.subscribed).length;
  const items: { key: Tab; label: string; count?: number }[] = [
    { key: "mine", label: "Minhas", count: active },
    { key: "catalog", label: "Catálogo", count: sources.length },
    { key: "suggest", label: "Sugestões", count: suggestionCount },
    { key: "add", label: "Adicionar" },
  ];
  return (
    <div className="mt-6">
      <div role="tablist" aria-label="Seções de fontes" className="tabs">
        {items.map((t) => (
          <button key={t.key} id={`tab-${t.key}`} role="tab" type="button" aria-selected={tab === t.key} aria-controls="painel-fontes" onClick={() => setTab(t.key)} className="tab">
            {t.label}{t.count != null && <span className="count">{t.count}</span>}
          </button>
        ))}
      </div>
      <div id="painel-fontes" role="tabpanel" aria-labelledby={`tab-${tab}`}>
        {tab === "mine" && <SourceManager key="mine" sources={sources} scope="mine" />}
        {tab === "catalog" && <SourceManager key="catalog" sources={sources} scope="catalog" />}
        {tab === "suggest" && <div className="mt-2">{suggestionCount > 0 ? suggestions : <div className="mt-6"><Empty title="Sem sugestões por enquanto">Assista e curta mais coisas: o Pulse sugere fontes parecidas com o que você vê.</Empty></div>}</div>}
        {tab === "add" && (
          <section className="surface mt-6 p-5 md:p-7" aria-labelledby="nova">
            <h2 id="nova" className="mb-1 text-xl font-bold tracking-tight md:text-2xl">Tem uma fonte que não está aqui?</h2>
            <p className="mb-4 text-mu">Cole o endereço e ela entra na hora, já com o primeiro conteúdo.</p>
            {add}
          </section>
        )}
      </div>
    </div>
  );
}
