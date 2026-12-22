"use client";

import { useSyncExternalStore } from "react";

/** Cores do avatar. Todas dão contraste suficiente com o texto branco. O padrão segue o vermelho do tema. */
export const AVATAR_COLORS = [
  { key: "pulse", label: "Vermelho Pulse", value: "var(--ac)" },
  { key: "ink", label: "Grafite", value: "#26231B" },
  { key: "blue", label: "Azul", value: "#2F5FD0" },
  { key: "green", label: "Verde", value: "#1F7A52" },
  { key: "purple", label: "Roxo", value: "#7A4FD1" },
  { key: "amber", label: "Âmbar", value: "#8F6200" },
  { key: "pink", label: "Rosa", value: "#C23A73" },
] as const;

const KEY = "pulse-avatar";
const EVT = "pulse-avatar-change";
const listen = (cb: () => void) => {
  window.addEventListener(EVT, cb);
  window.addEventListener("storage", cb);
  return () => { window.removeEventListener(EVT, cb); window.removeEventListener("storage", cb); };
};
const read = () => { try { return localStorage.getItem(KEY) ?? "pulse"; } catch { return "pulse"; } };

/** Cor escolhida (guardada neste aparelho). O servidor e a primeira pintura usam o vermelho padrão. */
export function useAvatarColor() {
  const key = useSyncExternalStore(listen, read, () => "pulse");
  const color = AVATAR_COLORS.find((c) => c.key === key) ?? AVATAR_COLORS[0];
  const set = (k: string) => { try { localStorage.setItem(KEY, k); } catch { /* sem armazenamento: vale só até recarregar */ } window.dispatchEvent(new Event(EVT)); };
  return { color, key: color.key, set };
}

export function Avatar({ initial, className = "size-8 text-sm" }: { initial: string; className?: string }) {
  const { color } = useAvatarColor();
  return <span aria-hidden style={{ backgroundColor: color.value }} className={`grid flex-none place-items-center rounded-full font-bold text-white ${className}`}>{initial}</span>;
}
