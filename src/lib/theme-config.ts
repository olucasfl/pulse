/**
 * Grupos de tema do filtro "Meus temas". Edite aqui para mudar o que cada chip pega.
 * - categories: categorias do catálogo de fontes (supabase/seed.sql). Qualquer item de uma fonte dessas entra.
 * - terms: palavras buscadas no título, no resumo e no nome da fonte (sem acento, palavra inteira).
 * - interest: chave de INTERESTS (pesquisa inicial); se a pessoa marcou esse interesse, o chip sobe na ordem.
 */
export interface ThemeGroup { key: string; label: string; categories: string[]; terms: string[]; interest?: string }

export const THEME_GROUPS: ThemeGroup[] = [
  {
    key: "religiao", label: "Religião", interest: "fe", categories: ["Fé"],
    terms: ["religiao", "catolicismo", "catolico", "catolica", "igreja", "missa", "biblia", "padre", "papa", "vaticano", "evangelho", "oracao", "espiritualidade", "cristao", "cristianismo", "santo", "santa", "fe", "terco", "teologia"],
  },
  {
    key: "futebol", label: "Futebol", interest: "esportes", categories: [],
    terms: ["futebol", "brasileirao", "libertadores", "copa do brasil", "copa do mundo", "selecao", "campeonato brasileiro", "serie a", "rodada", "gol", "gols", "técnico", "tecnico"],
  },
  { key: "corinthians", label: "Corinthians", categories: [], terms: ["corinthians", "timao", "neo quimica arena", "fiel torcida"] },
  { key: "tecnologia", label: "Tecnologia", interest: "tecnologia", categories: ["Tecnologia"], terms: ["tecnologia", "gadget", "smartphone", "celular", "hardware"] },
  { key: "ia", label: "IA", interest: "ia", categories: ["IA"], terms: ["inteligencia artificial", "ia", "chatgpt", "openai", "gemini", "claude", "anthropic", "llm"] },
  { key: "programacao", label: "Programação", interest: "programacao", categories: ["Programação"], terms: ["programacao", "software", "javascript", "typescript", "python", "react", "desenvolvedor"] },
  { key: "games", label: "Games", interest: "games", categories: ["Games"], terms: ["games", "game", "jogo", "playstation", "xbox", "nintendo", "steam"] },
];
