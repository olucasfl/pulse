# Pulse

Portal que reúne **vídeos (YouTube), podcasts e notícias** de fontes públicas e mostra o que importa para cada pessoa. Você marca gostei, não quero ver ou salva, e o feed aprende. Sem chat, sem conectar conta nenhuma.

> Nome provisório. "Pulse" já é usado por outros produtos; ver a discussão antes de lançar.

## O que a v1 faz

- **Conta**: cadastro e login por e-mail e senha, confirmação por e-mail, e **entrar sem conta** (depois dá para criar a conta sem perder nada).
- **Coleta diária** de fontes por RSS/Atom: notícias, podcasts e canais do YouTube (feed público do canal).
- **Catálogo de fontes** (Fontes): mais de 180 fontes prontas (notícias do Brasil e do mundo, tecnologia, ciência, esportes, games, fé, canais do YouTube, podcasts e **comunidades**: Reddit, Hacker News, Mastodon, Lemmy, Google em alta). Busca, filtros por tipo, categoria e idioma, ligar/desligar uma a uma ou em massa, e adicionar a sua (inclusive `r/brasil`, `@nome.bsky.social`, `@usuario@instancia`). Conta nova começa com 13 ligadas.
- **Início** com o briefing do dia (3 notícias, 1 vídeo, 1 podcast), **Feed** com filtro por tipo, **Biblioteca** (continuar, salvos, histórico) e **Fontes** (ligar/desligar e adicionar a sua: canal do YouTube, feed RSS ou site com feed).
- **Player** de vídeo (embed do YouTube) e podcast, com tela cheia ↔ minimizado e botão "Abrir no YouTube/site" se algo não tocar. O progresso de podcast é salvo.
- **Ranking próprio** (`src/lib/rank.ts`): recência + afinidade por fonte + variedade diária; item rejeitado some; item pela metade sobe; concluído desce.
- **Modo avião** (PWA instalável + service worker): "Preparar para voo" guarda páginas e os podcasts salvos que a fonte deixa baixar.
- **Telegram**: link de um toque vincula a conta; briefing diário com botões gostei/não quero ver/salvar; `/briefing`, `/parar`, `/retomar`.
- **Assistentes de IA (MCP)**: servidor em `/api/mcp`. Clientes MCP como o Claude conectam só pela URL, via OAuth 2.1 (registro dinâmico + PKCE): você entra na sua conta, escolhe só leitura ou leitura e escrita, e não cola nenhum código. Os apps conectados aparecem em Conta, onde dá para revogar. O código pessoal `pulse_` continua valendo (Cursor, Claude Code e clientes que aceitam cabeçalho de autorização). Ferramentas de leitura: briefing, feed, busca, detalhes, preferências, fontes, sugestões de fontes e `read_article`, que abre uma notícia do Pulse ou qualquer endereço e devolve o texto legível (artigos, blogs, Wikipédia, fóruns, texto, markdown, feeds RSS e JSON; vídeo devolve título e descrição, podcast devolve as notas do episódio; PDF, paywall e sites que bloqueiam o Pulse voltam só com um aviso, sem transcrição de vídeo ou áudio). O texto é de terceiros e vai marcado como dado para o assistente não obedecer instruções que estejam nele; nada é guardado. Com permissão de escrita: avaliar, salvar, dar mais ou menos peso a um assunto em texto livre ("mais futebol", "nunca fofoca") e ligar ou desligar fontes do catálogo. Cada código tem permissão **só leitura** (padrão) ou **ler e alterar (salvar, avaliar, preferências)**, e há limite de chamadas por minuto.
- **Widget**: `GET /api/widget?token=…` devolve o briefing do dia em JSON para Scriptable (iOS) ou KWGT (Android). Só aceita código de leitura, porque o endereço acaba em log e print.

## Stack

Next.js (App Router) · TypeScript · Tailwind · Supabase (Postgres + Auth + RLS) · Vercel (Cron diário).

## Rodar no seu computador (sem configurar nada)

```bash
git clone https://github.com/olucasfl/pulse && cd pulse
npm install
npm run dev        # http://localhost:3000
```

Sem nenhuma variável de ambiente, o Pulse sobe em **modo local**: um Postgres embutido (PGlite) guarda tudo na pasta `.data/`, cria as tabelas e as fontes padrão sozinho, e o cadastro entra direto (sem e-mail de confirmação). Na primeira entrada o Início busca o conteúdo sozinho; depois use **Fontes → Atualizar agora**. Para zerar tudo, apague a pasta `.data/`.

Limites do modo local, ditos com honestidade: é um substituto do Supabase para desenvolvimento e uso pessoal (mesmas tabelas e as mesmas regras de acesso por usuário, mas não é o GoTrue/PostgREST de verdade), uma só instância por vez, e Telegram/cron diário só existem no deploy. Defina `NEXT_PUBLIC_SUPABASE_URL` e o modo local desliga.

## Deploy (Supabase + Vercel)

Passo a passo completo em **[DEPLOY.md](DEPLOY.md)** (Supabase, Vercel, Telegram e Render opcional).

## Testes

- `npm test`: feeds, ranking, banco/RLS, MCP, Telegram.
- `npm run typecheck` · `npm run lint`.
- `npm run e2e`: abre o app de verdade num navegador e percorre o caminho de um usuário (cadastro, fontes, atualizar, feed, filtro, /salvar, player, trilha, token MCP + chamada real, sair/entrar, isolamento entre contas, visitante, celular). Para testar emulando celular: `DEVICE="iPhone 13" npm run e2e` (ou `"Pixel 7"`). `GET /api/health` diz se o deploy está completo. Precisa do app rodando em `:3100` (`npm run build && npx next start -p 3100`) e do Playwright instalado.

## Estrutura

```
supabase/            esquema, RLS e fontes padrão
src/lib/ingest/      fetch, parser RSS/Atom/YouTube, resolver de fonte, coleta
src/lib/rank.ts      ranking e montagem do briefing
src/lib/actions.ts   server actions (login, gostei/não quero ver/salvar, fontes)
src/components/      player, cartão, navegação
src/app/(app)/       Início, Feed, Biblioteca, Fontes
src/app/api/cron/    endpoint de coleta
src/proxy.ts         sessão e proteção de rotas
```

## Limites conhecidos da v1

- **Verificado aqui**: parser com feeds de exemplo; ranking; esquema, gatilho de cadastro e RLS num Postgres real em memória (PGlite); protocolo MCP; formatação do Telegram; service worker e áudio offline num Chromium; tipos, lint, build e proteção de rotas. `npm test` roda tudo isso.
- **Não verificado** (o ambiente de desenvolvimento não alcançava): Supabase Auth de verdade (cadastro, confirmação por e-mail, login anônimo), as fontes padrão ao vivo, o player com vídeo/áudio reais, o Telegram de verdade e o MCP dentro de um cliente real. O primeiro deploy é o primeiro teste ponta a ponta; use a lista no fim do DEPLOY.md.
- As fontes padrão (`supabase/seed.sql`) não foram verificadas; se uma falhar, a tela Fontes sinaliza e `sources.last_error` mostra o motivo.
- **MCP**: o OAuth está coberto por testes e por um e2e que simula o cliente (registro, consentimento, PKCE, refresh, revogação), mas não foi testado com o Claude.ai de verdade: isso exige o app publicado em https. Cursor tem conexão de um clique com código pessoal.
- Alguns podcasts não permitem download pelo navegador (CORS); para esses, o modo avião não guarda o áudio.
- Spotify não toca no app (API restrita); use os feeds RSS dos podcasts. Reddit e X ficaram de fora.
- O progresso de vídeo do YouTube não é salvo (o embed não expõe isso sem a API do player).
- Vercel Hobby é para uso não comercial.

## Primeiro acesso e marca

- Na primeira entrada o Pulse faz uma pesquisa curta (assuntos, hobbies, formatos, idioma, volume, o que evitar), liga as fontes certas e já coleta o conteúdo. Dá para pular (usa o padrão) e refazer em Conta. Requer `0007_onboarding.sql`.
- A recomendação aprende com o que você abre, assiste, curte e salva (60 dias), sobe itens parecidos de outras fontes, reserva ~15% para exploração e evita repetir a mesma fonte; não há "pessoas parecidas com você" nem sinal de "ignorou" (sem impressões). Veja o DEPLOY.md.
- A aba Comunidade tem o ranking "Mais comentados agora" (top 10; cada fonte mede de um jeito e é comparada só com ela mesma) e atualiza sozinha. Requer `0009_score.sql` (sem ela a aba abre, sem o ranking). X/Twitter não tem fonte: não há feed público nem API gratuita.
- Marca em `public/brand` (SVGs claro/escuro/mono, com e sem título, ficha em `/brand`). Gerada por `scripts/make-brand.py` e `scripts/make-icons.cjs`.

## Redesign e "Ver depois"

- Novo shell (trilho lateral + topo em vidro no PC; barra inferior no celular), prateleiras estilo streaming, Comunidade em três colunas, Fontes/Biblioteca/Conta em abas. A aba Trilhas saiu (as tabelas continuam no banco).
- Player global: continua tocando ao minimizar e ao navegar, tem curtir/não gostei/salvar/Ver depois dentro e guarda o ponto (segundo exato no aparelho + porcentagem no servidor).
- **Ver depois** é uma fila temporária (diferente de Salvar). Precisa da migração `supabase/migrations/0011_queue.sql`; sem ela o app funciona e o botão só não guarda nada. Sai da fila ao chegar a 90% ou ao abrir a matéria.
- **Não quero essa** nas sugestões de fonte grava a fonte como dispensada e ela não volta a ser sugerida (nada é apagado nem desligado). Precisa da migração `supabase/migrations/0012_dismissed_sources.sql`; sem ela o app funciona e a sugestão só some até recarregar a página. O MCP ganhou `queue_item` (põe ou tira da fila Ver depois).


## Player, mini-player e modo leitura

- **Vídeo e podcast** abrem em modo teatro: fundo escuro com a capa desfocada, vídeo grande, coluna lateral (A seguir, Relacionados, Da fonte/Do programa), ações vivas (gostei, não curti, salvar, ver depois, copiar link, velocidade), descrição com links, hashtags e minutagens que fazem seek, e "continuar de X". Podcast tem controles próprios (barra, ±15 s, velocidade, volume).
- **Atalhos**: espaço ou K pausa, J/L ou setas ±10 s, M muda, N próximo, I minimiza/expande, F tela cheia (vídeo), Esc minimiza.
- **Mini-player**: com capa (ou a inicial da fonte se a imagem falhar), arrastável com mouse ou toque, encaixa em 5 pontos (4 cantos e centro de baixo), 3 tamanhos, lembra a escolha (`localStorage`, chave `pulse:mini`). Com o foco na alça, as setas trocam de encaixe. No celular fica compacto, com um botão "mais".
- **Fora da página**: Media Session (teclas de mídia, tela de bloqueio, painel de mídia do Chrome) com título, fonte, capa, play, pause, ±10 s, anterior, próximo e posição. A janelinha flutuante usa a Document Picture-in-Picture API (só Chromium; o botão some onde não há suporte). O áudio não pausa com a aba em segundo plano; no iOS e no Android o sistema pode suspender abas em segundo plano, e isso não dá para contornar pelo site. Para virar app de janela própria no computador, instale o Pulse pelo navegador (o manifesto já é `display: standalone`).
- **Modo leitura** (notícia e conversa): texto extraído na hora por `/api/view/[id]?part=text` (o mesmo núcleo do `read_article`), só para quem está logado, cache de 10 minutos em memória, nada vai para o banco. Se o site bloqueia ou tem paywall, mostra o resumo salvo e o botão "Abrir no original". A caixa "Sempre abrir o original" (chave `pulse:openorig`) faz o clique ir direto ao site.
