"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";

/**
 * Título que mostra só algumas linhas e abre inteiro com animação.
 * PC: ao passar o mouse (ou focar) no bloco. Celular: botão "Ver título completo" (só aparece se o título foi cortado).
 */
export function ExpandableTitle({ as: Tag = "h3", text, clamp, className = "", style, hoverRoot, light = false }: {
  as?: "h1" | "h2" | "h3";
  text: string;
  /** Classes do corte, ex.: "line-clamp-2". */
  clamp: string;
  className?: string;
  style?: React.CSSProperties;
  /** Seletor do bloco maior que responde ao mouse (ex.: o destaque inteiro). Sem ele, só o título. */
  hoverRoot?: string;
  light?: boolean;
}) {
  const ref = useRef<HTMLElement>(null);
  const [open, setOpen] = useState(false);
  const [cut, setCut] = useState(false);
  const id = useId();

  const measure = useCallback(() => {
    const el = ref.current;
    if (el && !open) setCut(el.scrollHeight - el.clientHeight > 1);
  }, [open]);

  useEffect(() => {
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [measure, text]);

  const toggle = (next: boolean) => setOpen(next);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const root = (hoverRoot ? el.closest(hoverRoot) : null) ?? el;
    const fine = window.matchMedia("(hover: hover) and (pointer: fine)");
    const enter = () => fine.matches && cut && setOpen(true);
    const leave = () => fine.matches && setOpen(false);
    root.addEventListener("mouseenter", enter);
    root.addEventListener("mouseleave", leave);
    return () => { root.removeEventListener("mouseenter", enter); root.removeEventListener("mouseleave", leave); };
  }, [hoverRoot, cut]);

  // Altura animada: mede antes/depois da troca de classe.
  const prev = useRef<number | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (prev.current === null) { prev.current = el.offsetHeight; return; }
    const from = prev.current;
    el.style.height = "auto";
    const to = el.offsetHeight;
    prev.current = to;
    if (from === to || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    el.style.height = `${from}px`;
    el.style.overflow = "hidden";
    void el.offsetHeight;
    el.style.transition = "height .45s cubic-bezier(.2,.8,.2,1)";
    el.style.height = `${to}px`;
    const done = () => { el.style.height = ""; el.style.transition = ""; el.style.overflow = ""; el.removeEventListener("transitionend", done); };
    el.addEventListener("transitionend", done);
  }, [open]);

  return (
    <>
      <Tag ref={ref as never} id={id} className={`${className} ${open ? "" : clamp}`} style={style}>{text}</Tag>
      {(cut || open) && (
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => toggle(!open)}
          className={`mt-1 inline-flex w-fit items-center gap-1.5 text-xs font-semibold underline-offset-4 hover:underline md:hidden ${light ? "text-white/85" : "text-mu"}`}
        >
          {open ? "Ver menos" : "Ver título completo"}
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden className={`transition-transform duration-300 ${open ? "rotate-180" : ""}`}><path d="m6 9 6 6 6-6" /></svg>
        </button>
      )}
    </>
  );
}
