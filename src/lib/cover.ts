/** Matiz estável (0-359) a partir de um texto: itens sem imagem ganham uma capa própria, sempre igual. */
export function hueFor(text: string): number {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) >>> 0;
  return h % 360;
}

/** Capa lisa (cor sólida e sóbria) para itens sem imagem. */
export function coverColors(text: string): { bg: string; fg: string } {
  const h = hueFor(text);
  return { bg: `hsl(${h} 32% 32%)`, fg: `hsl(${h} 45% 90%)` };
}
