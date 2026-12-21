"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Logo } from "@/components/logo";
import { signOut } from "@/lib/actions";
import { clearOfflineData } from "@/lib/offline";

const ITEMS = [
  { href: "/", label: "Início", d: "M4 11l8-7 8 7v9h-5v-6H9v6H4z" },
  { href: "/noticias", label: "Notícias", d: "M5 4h11a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2zM18 9h2v9a2 2 0 0 1-2 2M8 8h7M8 12h7M8 16h4" },
  { href: "/assistir", label: "Vídeos e podcasts", short: "Assistir", d: "M5 5h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM10 9.5v5l4.5-2.5z" },
  { href: "/comunidade", label: "Comunidade", d: "M16 20v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 18.5V20M10 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M20 20v-1.5a3.5 3.5 0 0 0-2.5-3.35M15.5 4.2a3.5 3.5 0 0 1 0 6.6" },
  { href: "/feed", label: "Tudo", d: "M4 6h16M4 12h16M4 18h10", desktopOnly: true },
  { href: "/library", label: "Biblioteca", d: "M4 5h6a2 2 0 0 1 2 2v13a2 2 0 0 0-2-2H4zM20 5h-6a2 2 0 0 0-2 2v13a2 2 0 0 1 2-2h6z" },
  { href: "/tracks", label: "Trilhas", d: "M5 4v16M5 5h11l-2 3.5 2 3.5H5", desktopOnly: true },
  { href: "/sources", label: "Fontes", d: "M5 12a7 7 0 0 1 7 7M5 5a14 14 0 0 1 14 14M6 19h.01", desktopOnly: true },
  { href: "/account", label: "Conta", d: "M12 4a4 4 0 1 0 .01 0M4 21a8 8 0 0 1 16 0" },
] as { href: string; label: string; d: string; desktopOnly?: boolean; short?: string }[];

function Icon({ d }: { d: string }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={d} />
    </svg>
  );
}

export function Nav({ name }: { name: string }) {
  const path = usePathname();
  // Clique registrado na hora: o item acende e a barra aparece enquanto a tela nova carrega.
  const [going, setGoing] = useState<{ href: string; from: string } | null>(null);
  const pending = going && going.from === path ? going.href : null;
  const active = (href: string) => {
    const at = pending ?? path;
    return href === "/" ? at === "/" : at.startsWith(href);
  };
  const go = (href: string) => () => { if (!(href === "/" ? path === "/" : path.startsWith(href) && path === href)) setGoing({ href, from: path }); };
  const initial = (name.trim().charAt(0) || "P").toUpperCase();
  return (
    <>
      {pending && <div role="progressbar" aria-label="Carregando a tela" className="top-bar" />}
      <aside className="fixed inset-y-0 left-0 hidden w-60 flex-col gap-1 border-r border-ln bg-bg p-4 md:flex">
        <div className="px-3 pb-6 pt-1"><Logo className="text-xl" /></div>
        {ITEMS.map((i) => (
          <Link key={i.href} href={i.href} onClick={go(i.href)} aria-current={active(i.href) ? "page" : undefined}
            className={`group flex min-h-11 items-center gap-3 rounded-full px-4 transition-[background,color,transform] duration-300 ease-[var(--e1)] active:scale-[.98] ${active(i.href) ? "bg-tx font-semibold text-bg" : "text-mu hover:bg-sf2 hover:text-tx"}`}>
            <span className="transition-transform duration-300 ease-[var(--e1)] group-hover:scale-110"><Icon d={i.d} /></span>
            {i.label}
          </Link>
        ))}
        <div className="mt-auto flex items-center gap-3 border-t border-ln px-1 pt-4">
          <span aria-hidden className="grid size-9 flex-none place-items-center rounded-full bg-ac font-bold text-white">{initial}</span>
          <p className="min-w-0 flex-1 truncate text-sm text-mu">{name}</p>
          <form action={signOut} onSubmit={() => void clearOfflineData()}>
            <button className="min-h-11 rounded-full px-3 text-sm text-mu hover:bg-sf2 hover:text-tx">Sair</button>
          </form>
        </div>
      </aside>
      <nav aria-label="Navegação principal" className="glass fixed inset-x-3 bottom-3 z-20 flex rounded-[1.6rem] border border-ln p-1.5 shadow-[0_18px_40px_-18px_rgb(0_0_0/.5)] md:hidden">
        {ITEMS.filter((i) => !i.desktopOnly).map((i) => (
          <Link key={i.href} href={i.href} onClick={go(i.href)} aria-current={active(i.href) ? "page" : undefined}
            className={`flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 rounded-[1.2rem] text-[11px] transition-[background,color] duration-300 ${active(i.href) ? "bg-tx font-semibold text-bg" : "text-mu"}`}>
            <Icon d={i.d} />
            {i.short ?? i.label}
          </Link>
        ))}
      </nav>
    </>
  );
}
