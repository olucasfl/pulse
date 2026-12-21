"use client";

import { useRef, type KeyboardEvent, type ReactNode } from "react";
import { useUrlState } from "./use-url-state";

export type TabDef = { key: string; label: string };

/**
 * Abas de página que trocam na hora. Todos os painéis chegam prontos do servidor e ficam montados
 * (só um visível), então clicar não espera rede e o que foi digitado em outro painel não se perde.
 */
export function ClientTabs({ param, def, tabs, panels, initial, label, className = "" }: {
  param: string;
  def: string;
  tabs: TabDef[];
  panels: Record<string, ReactNode>;
  initial: string;
  label: string;
  className?: string;
}) {
  const keys = tabs.map((t) => t.key);
  const [v, set] = useUrlState({ [param]: { def, allowed: keys } }, { [param]: initial });
  const active = v[param];
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});

  const onKey = (e: KeyboardEvent) => {
    const i = keys.indexOf(active);
    const next = e.key === "ArrowRight" ? keys[(i + 1) % keys.length] : e.key === "ArrowLeft" ? keys[(i - 1 + keys.length) % keys.length] : e.key === "Home" ? keys[0] : e.key === "End" ? keys[keys.length - 1] : null;
    if (!next) return;
    e.preventDefault();
    set({ [param]: next });
    refs.current[next]?.focus();
  };

  return (
    <div className={className}>
      <div role="tablist" aria-label={label} className="tabs" onKeyDown={onKey}>
        {tabs.map((t) => (
          <button key={t.key} ref={(el) => { refs.current[t.key] = el; }} id={`aba-${param}-${t.key}`} role="tab" type="button" aria-selected={active === t.key} aria-controls={`painel-${param}-${t.key}`} tabIndex={active === t.key ? 0 : -1} onClick={() => set({ [param]: t.key })} className="tab">
            {t.label}
          </button>
        ))}
      </div>
      {tabs.map((t) => (
        <div key={t.key} id={`painel-${param}-${t.key}`} role="tabpanel" aria-labelledby={`aba-${param}-${t.key}`} hidden={active !== t.key} className={active === t.key ? "panel-in" : undefined}>
          {panels[t.key]}
        </div>
      ))}
    </div>
  );
}
