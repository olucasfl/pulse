import Link from "next/link";
import type { ReactNode } from "react";

export function RowSection({ title, href, children }: { title: string; href?: string; children: ReactNode }) {
  return (
    <section className="mt-10">
      <div className="mb-2 flex items-baseline justify-between">
        <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
        {href && <Link href={href} className="text-sm text-mu underline-offset-4 hover:underline">Ver tudo</Link>}
      </div>
      <div className="row">{children}</div>
    </section>
  );
}
