"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { Avatar, AVATAR_COLORS, useAvatarColor } from "@/components/avatar";
import { signOut } from "@/lib/actions";
import { clearOfflineData } from "@/lib/offline";

const ico = { width: 16, height: 16, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.9, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const;

/** Confirmação de saída: só sai quem confirma. Usada no menu do perfil e na Conta. */
export function SignOutDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const dlg = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const d = dlg.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={dlg} onClose={onClose} onClick={(e) => { if (e.target === dlg.current) onClose(); }} aria-labelledby={`${id}-t`} aria-describedby={`${id}-d`} className="m-auto w-[min(26rem,calc(100vw-2rem))] rounded-3xl border border-ln bg-bg p-0 text-tx shadow-[0_30px_80px_-20px_rgb(0_0_0/.55)] backdrop:bg-black/50 backdrop:backdrop-blur-sm">
      <form action={signOut} onSubmit={() => void clearOfflineData()} className="p-6">
        <h2 id={`${id}-t`} className="text-xl font-bold tracking-tight">Sair do Pulse?</h2>
        <p id={`${id}-d`} className="mt-2 text-sm text-mu">Você vai precisar entrar de novo. Os conteúdos guardados para uso sem internet neste aparelho serão apagados. Seus salvos, curtidas e fila continuam na sua conta.</p>
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" autoFocus onClick={onClose} className="inline-flex min-h-11 items-center justify-center rounded-full border border-ln px-5 text-sm font-semibold hover:bg-sf2">Cancelar</button>
          <button type="submit" className="inline-flex min-h-11 items-center justify-center rounded-full bg-[#B42A12] px-5 text-sm font-bold text-white hover:bg-[#9A230F]">Sair</button>
        </div>
      </form>
    </dialog>
  );
}

/** Botão "Sair" (vermelho) que abre a confirmação. */
export function SignOutButton({ className = "" }: { className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={`inline-flex min-h-11 items-center justify-center rounded-full border border-[#B42A12]/40 px-5 text-sm font-semibold text-[#B42A12] transition-colors hover:bg-[#B42A12] hover:text-white dark:text-[#FF7B62] ${className}`}>Sair</button>
      <SignOutDialog open={open} onClose={() => setOpen(false)} />
    </>
  );
}

/** Menu do perfil no topo: conta, cor do avatar e "Sair" (vermelho, com confirmação). */
export function UserMenu({ name, onNavigate }: { name: string; onNavigate?: (href: string) => () => void }) {
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const { key, set } = useAvatarColor();
  const btn = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const id = useId();
  const initial = (name.trim().charAt(0) || "P").toUpperCase();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); btn.current?.focus(); } };
    const onDown = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node) && !btn.current?.contains(e.target as Node)) setOpen(false); };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onDown);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("pointerdown", onDown); };
  }, [open]);


  return (
    <div className="relative">
      <button ref={btn} type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls={id} aria-haspopup="menu" className="inline-flex min-h-11 items-center gap-2 rounded-full border border-ln bg-sf/70 py-1 pl-1 pr-3 transition-colors hover:bg-sf2 max-md:pr-1">
        <Avatar initial={initial} className="size-9 text-sm" />
        <span className="hidden max-w-40 truncate text-sm font-semibold md:block">{name}</span>
        <svg {...ico} className={`hidden text-mu transition-transform md:block ${open ? "rotate-180" : ""}`}><path d="M6 9l6 6 6-6" /></svg>
        <span className="sr-only">Menu da conta</span>
      </button>

      {open && (
        <div ref={box} id={id} role="menu" aria-label="Conta" className="absolute right-0 top-[calc(100%+.5rem)] z-50 w-72 rounded-2xl border border-ln bg-bg p-2 shadow-[0_24px_60px_-24px_rgb(0_0_0/.45)]">
          <div className="flex items-center gap-3 px-3 py-3">
            <Avatar initial={initial} className="size-11 text-base" />
            <div className="min-w-0"><p className="truncate font-semibold">{name}</p><p className="text-xs text-mu">Sua conta no Pulse</p></div>
          </div>
          <Link role="menuitem" href="/account" onClick={() => { onNavigate?.("/account")(); setOpen(false); }} className="flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium hover:bg-sf2">
            <svg {...ico}><path d="M12 4a4 4 0 1 0 .01 0M4 21a8 8 0 0 1 16 0" /></svg>Conta e preferências
          </Link>
          <div className="px-3 pb-2 pt-3">
            <p className="eyebrow">Cor do perfil</p>
            <div role="radiogroup" aria-label="Cor do perfil" className="mt-2 flex flex-wrap gap-2">
              {AVATAR_COLORS.map((c) => (
                <button key={c.key} type="button" role="radio" aria-checked={key === c.key} aria-label={c.label} title={c.label} onClick={() => set(c.key)} style={{ backgroundColor: c.value }} className={`size-8 rounded-full ring-offset-2 ring-offset-[var(--bg)] transition-transform hover:scale-110 ${key === c.key ? "ring-2 ring-[var(--tx)]" : ""}`} />
              ))}
            </div>
          </div>
          <div className="mt-1 border-t border-ln pt-2">
            <button type="button" role="menuitem" onClick={() => { setOpen(false); setConfirm(true); }} className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-sm font-semibold text-[#B42A12] hover:bg-[#B42A12]/10 dark:text-[#FF7B62]">
              <svg {...ico}><path d="M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4M15 8l4 4-4 4M19 12H9" /></svg>Sair
            </button>
          </div>
        </div>
      )}

      <SignOutDialog open={confirm} onClose={() => { setConfirm(false); btn.current?.focus(); }} />
    </div>
  );
}
