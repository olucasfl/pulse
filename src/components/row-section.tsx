import Link from "next/link";
import type { ReactNode } from "react";

export function RowSection({ title, sub, href, children }: { title: string; sub?: string; href?: string; children: ReactNode }) {
  return (
    <section className="mt-14 md:mt-20">
      <div className="mb-4 flex items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight md:text-4xl">{title}</h2>
          {sub && <p className="mt-1 text-mu">{sub}</p>}
        </div>
        {href && (
          <Link href={href} className="link-arrow shrink-0 text-sm font-semibold">
            Ver tudo
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 12h14M13 6l6 6-6 6" /></svg>
          </Link>
        )}
      </div>
      <div className="row">{children}</div>
    </section>
  );
}
