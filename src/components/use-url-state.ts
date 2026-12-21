"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type Spec = Record<string, { def: string; allowed?: readonly string[] }>;
type Values<S extends Spec> = { [K in keyof S]: string };

function read<S extends Spec>(spec: S, search: string, fallback: Values<S>): Values<S> {
  const q = new URLSearchParams(search);
  const out = { ...fallback };
  for (const k of Object.keys(spec) as (keyof S & string)[]) {
    const v = q.get(k);
    if (v == null) out[k] = spec[k].def;
    else if (!spec[k].allowed || spec[k].allowed!.includes(v)) out[k] = v;
    else out[k] = spec[k].def;
  }
  return out;
}

/**
 * Estado de filtro/aba que mora na URL (compartilhável, o voltar do navegador funciona),
 * mas troca na hora: o clique só atualiza o estado do React e a barra de endereço, sem pedir nada ao servidor.
 * `initial` vem do servidor (searchParams), então a primeira pintura já bate.
 */
export function useUrlState<S extends Spec>(spec: S, initial: Values<S>): [Values<S>, (patch: Partial<Values<S>>, opts?: { replace?: boolean }) => void] {
  const [state, setState] = useState<Values<S>>(initial);
  const specRef = useRef(spec);
  const initRef = useRef(initial);

  useEffect(() => {
    const onPop = () => setState(read(specRef.current, window.location.search, initRef.current));
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const set = useCallback((patch: Partial<Values<S>>, opts?: { replace?: boolean }) => {
    setState((cur) => ({ ...cur, ...patch }));
    const q = new URLSearchParams(window.location.search);
    for (const [k, v] of Object.entries(patch) as [string, string][]) {
      if (v === specRef.current[k]?.def) q.delete(k); else q.set(k, v);
    }
    const s = q.toString();
    const url = s ? `${window.location.pathname}?${s}` : window.location.pathname;
    if (opts?.replace) window.history.replaceState(null, "", url); else window.history.pushState(null, "", url);
  }, []);

  return [state, set];
}
