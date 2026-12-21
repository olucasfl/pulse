import Link from "next/link";
import type { ReactNode } from "react";

export function RowSection({ title, href, children }: { title: string; href?: string; children: ReactNode }) {
  return (
    <section className="mt-12">
      <div className="rule mb-3 flex items-baseline justify-between pt-2">
        <h2 className="text-2xl font-semibold">{title}</h2>
        {href && <Link href={href} className="text-sm text-mu underline-offset-4 hover:underline">Ver tudo</Link>}
      </div>
      <div className="row">{children}</div>
    </section>
  );
}
