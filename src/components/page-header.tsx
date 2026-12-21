import type { ReactNode } from "react";

/** Cabeçalho de página: etiqueta pequena, título grande e uma linha de apoio. Entra com animação. */
export function PageHeader({ kicker, title, sub, children }: { kicker?: string; title: string; sub?: ReactNode; children?: ReactNode }) {
  return (
    <header className="pb-2 pt-8 md:pt-12">
      {kicker && <p className="kicker rise mb-3">{kicker}</p>}
      <h1 className="rise text-balance text-4xl font-bold leading-[1.02] tracking-tight md:text-6xl" style={{ "--d": 1 } as React.CSSProperties}>{title}</h1>
      {sub && <p className="rise mt-3 max-w-2xl text-lg text-mu md:text-xl" style={{ "--d": 2 } as React.CSSProperties}>{sub}</p>}
      {children && <div className="rise mt-5" style={{ "--d": 3 } as React.CSSProperties}>{children}</div>}
    </header>
  );
}
