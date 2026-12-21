"use client";

import Link from "next/link";
import { useMemo } from "react";
import { Empty } from "@/components/empty";
import { passesThemes, themeCounts, type Theme, type ThemedItem } from "@/lib/themes";
import { useUrlState } from "./use-url-state";

/**
 * Filtro "Meus temas": chips com contagem, seleção múltipla (união), URL ?tema=a,b via replaceState.
 * `pool` é a lista completa da tela (para casar cada item uma vez); `scope` é o que sobra depois dos outros filtros (tipo, idioma...).
 */
export function useThemeFilter<T extends ThemedItem & { id: string }>(pool: T[], themes: Theme[], initial: string) {
  const [v, set] = useUrlState({ tema: { def: "" } }, { tema: initial });
  const valid = useMemo(() => new Set(themes.map((t) => t.key)), [themes]);
  const selected = useMemo(() => v.tema.split(",").filter((k) => valid.has(k)), [v.tema, valid]);
  const { byItem } = useMemo(() => themeCounts(pool, themes), [pool, themes]);
  const write = (next: string[]) => set({ tema: next.join(",") }, { replace: true });
  return {
    selected,
    toggle: (k: string) => write(selected.includes(k) ? selected.filter((x) => x !== k) : [...selected, k]),
    clear: () => write([]),
    byItem,
    apply: <U extends { id: string }>(items: U[]) => items.filter((i) => passesThemes(byItem.get(i.id), selected)),
    countsFor: (scope: { id: string }[]) => {
      const c = new Map<string, number>();
      for (const i of scope) for (const k of byItem.get(i.id) ?? []) c.set(k, (c.get(k) ?? 0) + 1);
      return c;
    },
  };
}

export function ThemeBar({ themes, counts, selected, onToggle, onClear }: { themes: Theme[]; counts: Map<string, number>; selected: string[]; onToggle: (k: string) => void; onClear: () => void }) {
  const shown = themes.filter((t) => (counts.get(t.key) ?? 0) > 0 || selected.includes(t.key));
  if (shown.length === 0) return null;
  return (
    <div role="group" aria-label="Meus temas" className="mt-4 flex items-center gap-2">
      <span className="eyebrow flex-none">Meus temas</span>
      <div className="flex min-w-0 flex-1 gap-2 overflow-x-auto pb-1">
        {shown.map((t) => (
          <button key={t.key} type="button" className="chip flex-none" aria-pressed={selected.includes(t.key)} onClick={() => onToggle(t.key)}>
            {t.label} <span className="font-mono text-xs opacity-70">{counts.get(t.key) ?? 0}</span>
          </button>
        ))}
      </div>
      {selected.length > 0 && <button type="button" onClick={onClear} className="flex-none text-sm font-semibold underline underline-offset-4">Limpar</button>}
    </div>
  );
}

export function ThemeEmpty({ themes, selected, empty }: { themes: Theme[]; selected: string[]; empty: string }) {
  if (selected.length === 0) return <Empty title={empty} action={<Link href="/sources" className="btn-ghost">Ajustar minhas fontes</Link>}>Ligue mais fontes ou troque o filtro.</Empty>;
  const names = selected.map((k) => themes.find((t) => t.key === k)?.label ?? k).join(", ");
  return (
    <Empty title={`Nada de ${names} por aqui ainda.`} action={<Link href="/sources" className="btn-ghost">Ligar fontes desse tema</Link>}>
      Nenhum item com esse filtro. Veja as sugestões em Fontes ou limpe o tema.
    </Empty>
  );
}
