"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "@/lib/actions";
import { clearOfflineData } from "@/lib/offline";

const ITEMS = [
  { href: "/", label: "Início", d: "M4 11l8-7 8 7v9h-5v-6H9v6H4z" },
  { href: "/feed", label: "Feed", d: "M4 6h16M4 12h16M4 18h10" },
  { href: "/library", label: "Biblioteca", d: "M4 5h6a2 2 0 0 1 2 2v13a2 2 0 0 0-2-2H4zM20 5h-6a2 2 0 0 0-2 2v13a2 2 0 0 1 2-2h6z" },
  { href: "/tracks", label: "Trilhas", d: "M5 4v16M5 5h11l-2 3.5 2 3.5H5", desktopOnly: true },
  { href: "/sources", label: "Fontes", d: "M5 12a7 7 0 0 1 7 7M5 5a14 14 0 0 1 14 14M6 19h.01" },
  { href: "/account", label: "Conta", d: "M12 4a4 4 0 1 0 .01 0M4 21a8 8 0 0 1 16 0" },
] as { href: string; label: string; d: string; desktopOnly?: boolean }[];

function Icon({ d }: { d: string }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={d} />
    </svg>
  );
}

export function Nav({ name }: { name: string }) {
  const path = usePathname();
  const active = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));
  return (
    <>
      <aside className="fixed inset-y-0 left-0 hidden w-60 flex-col gap-1 border-r border-ln bg-bg p-4 md:flex">
        <div className="flex items-center gap-2.5 px-3 pb-5 pt-1">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icons/icon-192.png" alt="" className="size-8 rounded-lg" />
          <span className="text-xl font-bold tracking-tight">Pulse</span>
        </div>
        {ITEMS.map((i) => (
          <Link key={i.href} href={i.href} aria-current={active(i.href) ? "page" : undefined}
            className={`flex min-h-11 items-center gap-3 rounded-lg px-3 ${active(i.href) ? "bg-sf2 font-semibold text-tx shadow-[inset_3px_0_0_var(--ac)]" : "text-mu hover:bg-sf2"}`}>
            <Icon d={i.d} />
            {i.label}
          </Link>
        ))}
        <div className="mt-auto border-t border-ln pt-3">
          <p className="truncate px-3 pb-2 text-sm text-mu">{name}</p>
          <form action={signOut} onSubmit={() => void clearOfflineData()}>
            <button className="min-h-11 w-full rounded-xl px-3 text-left text-mu hover:bg-sf">Sair</button>
          </form>
        </div>
      </aside>
      <nav aria-label="Navegação principal" className="fixed inset-x-0 bottom-0 z-20 flex border-t border-ln bg-bg pb-2 md:hidden">
        {ITEMS.filter((i) => !i.desktopOnly).map((i) => (
          <Link key={i.href} href={i.href} className={`flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] ${active(i.href) ? "font-semibold text-tx" : "text-mu"}`}>
            <Icon d={i.d} />
            {i.label}
          </Link>
        ))}
      </nav>
    </>
  );
}
