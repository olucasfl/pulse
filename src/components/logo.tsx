/** Marca do Pulse em SVG. Segue a cor do texto (claro/escuro) e usa o vermelho do tema no ponto. */
const LINE = "M18 10V54M18 10H32A14 14 0 0 1 32 38H18";

export function LogoMark({ className = "size-8", dot }: { className?: string; dot?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden fill="none">
      <path d={LINE} stroke="currentColor" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="32" cy="24" r="5.5" fill={dot ?? "var(--ac)"} />
    </svg>
  );
}

/** Símbolo + nome. O nome usa a fonte do app (Geist, peso 800), igual ao arquivo de marca. */
export function Logo({ className = "", dot, mark }: { className?: string; dot?: string; mark?: boolean }) {
  if (mark) return <LogoMark className="size-8" dot={dot} />;
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <LogoMark className="h-[1.35em] w-[1.35em]" dot={dot} />
      <span className="text-[1.25em] font-extrabold leading-none tracking-[-0.04em]">Pulse</span>
    </span>
  );
}
