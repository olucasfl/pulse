"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Logo } from "@/components/logo";
import { useQueue } from "@/components/queue";
import { signOut } from "@/lib/actions";
import { clearOfflineData } from "@/lib/offline";

interface Item { href: string; label: string; d: string; full?: string; mobile?: boolean }

const ITEMS: Item[] = [
  { href: "/", label: "Início", d: "M4 11l8-7 8 7v9h-5v-6H9v6H4z", mobile: true },
  { href: "/noticias", label: "Notícias", d: "M5 4h11a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2zM18 9h2v9a2 2 0 0 1-2 2M8 8h7M8 12h7M8 16h4", mobile: true },
  { href: "/assistir", label: "Assistir", full: "Vídeos e podcasts", d: "M5 5h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM10 9.5v5l4.5-2.5z", mobile: true },
  { href: "/comunidade", label: "Comunidade", d: "M16 20v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 18.5V20M10 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M20 20v-1.5a3.5 3.5 0 0 0-2.5-3.35M15.5 4.2a3.5 3.5 0 0 1 0 6.6", mobile: true },
  { href: "/library", label: "Biblioteca", d: "M4 5h6a2 2 0 0 1 2 2v13a2 2 0 0 0-2-2H4zM20 5h-6a2 2 0 0 0-2 2v13a2 2 0 0 1 2-2h6z", mobile: true },
  { href: "/sources", label: "Fontes", d: "M5 12a7 7 0 0 1 7 7M5 5a14 14 0 0 1 14 14M6 19h.01" },
];
const ACCOUNT: Item = { href: "/account", label: "Conta", d: "M12 4a4 4 0 1 0 .01 0M4 21a8 8 0 0 1 16 0" };

const TITLES: [string, string][] = [["/noticias", "Notícias"], ["/assistir", "Vídeos e podcasts"], ["/comunidade", "Comunidade"], ["/library", "Biblioteca"], ["/sources", "Fontes"], ["/account", "Conta"], ["/feed", "Tudo"]];

function Icon({ d, size = 22 }: { d: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={d} />
    </svg>
  );
}

export function Nav({ name }: { name: string }) {
  const path = usePathname();
  const queued = useQueue().items.length;
  // Clique registrado na hora: o item acende e a barra aparece enquanto a tela nova carrega.
  const [going, setGoing] = useState<{ href: string; from: string } | null>(null);
  const pending = going && going.from === path ? going.href : null;
  const active = (href: string) => {
    const at = pending ?? path;
    return href === "/" ? at === "/" : at.startsWith(href);
  };
  const go = (href: string) => () => { if (path !== href) setGoing({ href, from: path }); };
  const initial = (name.trim().charAt(0) || "P").toUpperCase();
  const here = TITLES.find(([p]) => (pending ?? path).startsWith(p))?.[1] ?? "Início";

  return (
    <>
      {pending && <div role="progressbar" aria-label="Carregando a tela" className="top-bar" />}

      {/* PC: trilho de ícones à esquerda */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[5.5rem] flex-col items-center gap-1 border-r border-ln bg-bg/80 py-5 backdrop-blur-xl md:flex" aria-label="Navegação principal">
        <Link href="/" onClick={go("/")} aria-label="Pulse, início" className="mb-5 grid size-12 place-items-center rounded-2xl transition-transform duration-300 hover:scale-105"><Logo mark /></Link>
        {ITEMS.map((i) => (
          <Link key={i.href} href={i.href} onClick={go(i.href)} aria-current={active(i.href) ? "page" : undefined} className="rail-link">
            <Icon d={i.d} />
            <span>{i.label}</span>
            {i.href === "/library" && queued > 0 && <span className="absolute right-3 top-1.5 grid min-w-4 place-items-center rounded-full bg-ac px-1 font-mono text-[10px] font-bold text-white" aria-label={`${queued} em Ver depois`}>{queued}</span>}
          </Link>
        ))}
        <div className="mt-auto grid justify-items-center gap-2">
          <Link href={ACCOUNT.href} onClick={go(ACCOUNT.href)} aria-current={active(ACCOUNT.href) ? "page" : undefined} className="rail-link">
            <span className="grid size-8 place-items-center rounded-full bg-ac text-sm font-bold text-white" aria-hidden>{initial}</span>
            <span>Conta</span>
          </Link>
        </div>
      </aside>

      {/* Topo fixo, vidro: no PC mostra onde você está; no celular, a marca e a conta */}
      <header className="topbar glass-2 border-x-0 border-t-0 md:pl-[5.5rem]">
        <div className="mx-auto flex h-14 max-w-[90rem] items-center gap-3 px-4 md:h-16 md:px-8">
          <Link href="/" onClick={go("/")} className="md:hidden" aria-label="Pulse, início"><Logo className="text-xl" /></Link>
          <p className="hidden font-semibold tracking-tight md:block" aria-hidden>{here}</p>
          <div className="ml-auto flex items-center gap-2">
            <p className="hidden max-w-48 truncate text-sm text-mu md:block">{name}</p>
            <form action={signOut} onSubmit={() => void clearOfflineData()}>
              <button className="inline-flex min-h-10 items-center rounded-full px-3 text-sm text-mu transition-colors hover:bg-sf2 hover:text-tx">Sair</button>
            </form>
            <Link href={ACCOUNT.href} onClick={go(ACCOUNT.href)} aria-label="Conta" className="grid size-10 place-items-center rounded-full bg-ac text-sm font-bold text-white transition-transform hover:scale-105 md:hidden">{initial}</Link>
          </div>
        </div>
      </header>

      {/* Celular: barra inferior em vidro */}
      <nav aria-label="Navegação principal" className="glass-2 !bg-[color-mix(in_oklab,var(--bg)_94%,transparent)] fixed inset-x-3 bottom-3 z-30 flex rounded-[1.7rem] p-1.5 shadow-[0_18px_40px_-18px_rgb(0_0_0/.5)] md:hidden">
        {ITEMS.filter((i) => i.mobile).map((i) => (
          <Link key={i.href} href={i.href} onClick={go(i.href)} aria-current={active(i.href) ? "page" : undefined}
            className={`flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 rounded-[1.3rem] text-[11px] transition-[background,color] duration-300 ${active(i.href) ? "bg-tx font-semibold text-bg" : "text-mu"}`}>
            <span className="relative"><Icon d={i.d} />{i.href === "/library" && queued > 0 && <span className="absolute -right-2.5 -top-1.5 grid min-w-4 place-items-center rounded-full bg-ac px-1 font-mono text-[10px] font-bold text-white" aria-label={`${queued} em Ver depois`}>{queued}</span>}</span>
            {i.label}
          </Link>
        ))}
      </nav>
    </>
  );
}
