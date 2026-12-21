import type { ReactNode } from "react";

/** Estado vazio: ilustração geométrica discreta, uma frase e a próxima ação. */
export function Empty({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="surface-flat relative grid justify-items-center gap-3 overflow-hidden px-6 py-14 text-center">
      <svg aria-hidden width="72" height="72" viewBox="0 0 72 72" fill="none" className="text-mu">
        <circle cx="36" cy="36" r="34" stroke="currentColor" strokeOpacity=".25" strokeWidth="2" strokeDasharray="3 6" />
        <circle cx="36" cy="36" r="20" stroke="currentColor" strokeOpacity=".4" strokeWidth="2" />
        <circle cx="36" cy="36" r="6" fill="var(--ac)" />
      </svg>
      <p className="text-lg font-semibold">{title}</p>
      {children && <p className="max-w-md text-mu">{children}</p>}
      {action}
    </div>
  );
}
