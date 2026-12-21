"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

/**
 * Prateleira horizontal (estilo streaming): rolagem suave com snap, setas no PC e teclado (setas esquerda/direita).
 * No celular só se arrasta. As bordas esmaecem quando há mais itens para o lado.
 */
export function Shelf({ label, children, className = "" }: { label: string; children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState({ start: true, end: false });

  const measure = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    setEdge({ start: el.scrollLeft < 8, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 8 });
  }, []);

  useEffect(() => {
    measure();
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [measure]);

  const go = (dir: 1 | -1) => {
    const el = ref.current;
    if (el) el.scrollBy({ left: dir * el.clientWidth * 0.85, behavior: "smooth" });
  };

  const arrow = (dir: 1 | -1, off: boolean) => (
    <button
      type="button"
      tabIndex={-1}
      aria-label={dir === 1 ? "Ver os próximos" : "Ver os anteriores"}
      disabled={off}
      onClick={() => go(dir)}
      className={`shelf-btn glass-2 ${dir === 1 ? "next" : "prev"}`}
    >
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d={dir === 1 ? "M9 5l7 7-7 7" : "M15 5l-7 7 7 7"} />
      </svg>
    </button>
  );

  return (
    <div className={`shelf ${className}`}>
      {arrow(-1, edge.start)}
      <div
        ref={ref}
        role="group"
        aria-label={label}
        tabIndex={0}
        onScroll={measure}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") { e.preventDefault(); go(1); }
          if (e.key === "ArrowLeft") { e.preventDefault(); go(-1); }
        }}
        className="shelf-track"
        style={{
          maskImage: `linear-gradient(to right, ${edge.start ? "#000" : "transparent"}, #000 2rem, #000 calc(100% - 2rem), ${edge.end ? "#000" : "transparent"})`,
          WebkitMaskImage: `linear-gradient(to right, ${edge.start ? "#000" : "transparent"}, #000 2rem, #000 calc(100% - 2rem), ${edge.end ? "#000" : "transparent"})`,
        }}
      >
        {children}
      </div>
      {arrow(1, edge.end)}
    </div>
  );
}
