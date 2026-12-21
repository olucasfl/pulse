import Link from "next/link";
import type { ReactNode } from "react";
import { Shelf } from "./ui/shelf";

const Arrow = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 12h14M13 6l6 6-6 6" /></svg>
);

/** Cabeçalho de seção: título forte, apoio em cinza e um atalho "Ver tudo". */
export function SectionHead({ title, sub, href, onMore, linkLabel = "Ver tudo", id, children }: { title: string; sub?: string; href?: string; onMore?: () => void; linkLabel?: string; id?: string; children?: ReactNode }) {
  return (
    <div className="mb-3 flex items-end justify-between gap-4">
      <div className="min-w-0">
        <h2 id={id} className="sect-title">{title}</h2>
        {sub && <p className="sect-sub">{sub}</p>}
      </div>
      <div className="flex shrink-0 items-center gap-3">
        {children}
        {href && <Link href={href} className="link-arrow text-sm font-semibold">{linkLabel}<Arrow /></Link>}
        {!href && onMore && <button type="button" onClick={onMore} className="link-arrow text-sm font-semibold">{linkLabel}<Arrow /></button>}
      </div>
    </div>
  );
}

/** Seção com prateleira horizontal. */
export function ShelfSection({ title, sub, href, onMore, children, className = "mt-10 md:mt-14" }: { title: string; sub?: string; href?: string; onMore?: () => void; children: ReactNode; className?: string }) {
  return (
    <section className={className} aria-label={title}>
      <SectionHead title={title} sub={sub} href={href} onMore={onMore} />
      <Shelf label={title}>{children}</Shelf>
    </section>
  );
}

/** Seção com conteúdo livre (grade, lista...). */
export function Block({ title, sub, href, children, className = "mt-10 md:mt-14", id }: { title: string; sub?: string; href?: string; children: ReactNode; className?: string; id?: string }) {
  return (
    <section className={className} aria-labelledby={id}>
      <SectionHead title={title} sub={sub} href={href} id={id} />
      {children}
    </section>
  );
}
