# Pulse

Portal que reúne **vídeos (YouTube), podcasts e notícias** de fontes públicas e mostra o que importa para cada pessoa. Você marca 👍/👎/salvar, e o feed aprende. Sem chat, sem conectar conta nenhuma.

> Nome provisório. "Pulse" já é usado por outros produtos; ver a discussão antes de lançar.

## O que a v1 faz

- Criar conta, entrar e sair (Supabase Auth, e-mail e senha).
- Coleta diária de fontes por RSS/Atom: notícias, podcasts e canais do YouTube (feed público do canal).
- **Início**: briefing do dia (3 notícias, 1 vídeo, 1 podcast) + mais itens.
- **Feed** com filtro por tipo, **Biblioteca** (continuar, salvos, histórico) e **Fontes** (ligar/desligar e adicionar a sua: canal do YouTube por endereço ou `@nome`, feed RSS, ou site que tenha feed).
- Player: vídeo (embed do YouTube) e podcast (áudio da fonte), com **tela cheia ↔ minimizado** e botão "Abrir no YouTube/site" se algo não tocar. O progresso de podcast é salvo.
- Ranking próprio (`src/lib/rank.ts`): recência + afinidade por fonte + variedade diária; 👎 some; item pela metade sobe; concluído desce.

## Stack

Next.js (App Router) · TypeScript · Tailwind · Supabase (Postgres + Auth + RLS) · Vercel (Cron diário).

## Rodando

1. Crie um projeto no [Supabase](https://supabase.com). No **SQL Editor**, rode `supabase/migrations/0001_init.sql` e depois `supabase/seed.sql`.
2. Em Auth > Providers > Email, para testar rápido desligue "Confirm email".
3. Copie `.env.example` para `.env.local` e preencha (URL, anon key, service role key, `CRON_SECRET`).
4. `npm install && npm run dev` e abra http://localhost:3000.
5. Faça a primeira coleta: `curl -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/cron/ingest`.

No Vercel, defina as mesmas variáveis. `vercel.json` já agenda a coleta diária (09:00 UTC); o Vercel manda o `CRON_SECRET` sozinho.

## Testes

`npm test` (leitura de feeds, ranking, bloqueio de endereços internos) · `npm run typecheck` · `npm run lint`.

## Estrutura

```
supabase/            esquema, RLS e fontes padrão
src/lib/ingest/      fetch, parser RSS/Atom/YouTube, resolver de fonte, coleta
src/lib/rank.ts      ranking e montagem do briefing
src/lib/actions.ts   server actions (login, 👍/👎/salvar, fontes)
src/components/      player, cartão, navegação
src/app/(app)/       Início, Feed, Biblioteca, Fontes
src/app/api/cron/    endpoint de coleta
src/proxy.ts         sessão e proteção de rotas
```

## Limites conhecidos da v1

- **Não foi testado contra um Supabase de verdade nem contra os feeds reais**: o ambiente de desenvolvimento não tinha acesso a eles. Testado: parser com feeds de exemplo, ranking, tipos, lint, build e proteção de rotas. Falta o primeiro teste ponta a ponta.
- As fontes padrão (`supabase/seed.sql`) são endereços que não foram verificados. Se uma falhar, `sources.last_error` mostra o motivo e a tela Fontes sinaliza.
- Spotify não toca no app (API restrita); use feeds RSS dos podcasts. Reddit e X ficaram de fora.
- Sem modo offline, PWA, trilhas, Telegram ou conexão com assistentes (MCP) ainda.
- O progresso de vídeo do YouTube não é salvo (o embed não expõe isso sem a API do player).
