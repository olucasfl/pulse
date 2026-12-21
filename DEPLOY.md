# Deploy: Supabase + Vercel (+ Render opcional)

Tempo estimado: 20 minutos. Tudo cabe nos planos gratuitos.

## 1. Supabase

1. Crie um projeto em supabase.com.
2. **SQL Editor**: rode, nesta ordem, o conteúdo de
   `supabase/migrations/0001_init.sql`, `supabase/migrations/0002_features.sql`, `supabase/migrations/0003_token_scope.sql`, `supabase/migrations/0004_community.sql`, `supabase/migrations/0005_oauth.sql`, `supabase/migrations/0006_topics.sql`, `supabase/migrations/0007_onboarding.sql` (pesquisa de preferências), `supabase/migrations/0008_grants.sql` (permissões das tabelas), `supabase/migrations/0009_score.sql` (medida "mais comentados" da aba Comunidade; sem ela a aba funciona, só sem o ranking), `supabase/migrations/0010_learned.sql` (guarda os pesos aprendidos; sem ela tudo funciona com os pesos padrão) e `supabase/seed.sql` (o seed carrega o catálogo de ~190 fontes; rode de novo quando ele mudar). Os endereços do catálogo não foram testados contra a internet real, e o Reddit costuma bloquear IPs de nuvem (Vercel); em casa funciona. X/Twitter não tem feed público: só com RSSHub/Nitter próprio.
3. **Project Settings > API**: anote a *Project URL*, a chave *anon* e a *service_role* (esta é secreta).
4. **Authentication > URL Configuration**: em *Site URL* coloque o endereço do Vercel (passo 2) e adicione-o em *Redirect URLs*.
5. **Authentication > Providers > Email**: deixe "Confirm email" ligado em produção.
6. **Authentication > Email Templates > Confirm signup**: troque o link por
   `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email`
   (sem isso o link de confirmação não entra no app).
7. Para o botão **Entrar sem conta**: Authentication > Sign In / Providers > ative *Allow anonymous sign-ins*. Sem isso o botão mostra um aviso.
8. O e-mail padrão do Supabase tem limite baixo de envios. Para uso real, configure um SMTP próprio em Authentication > SMTP.

## 2. Vercel

1. Importe o repositório `olucasfl/pulse` em vercel.com/new (framework: Next.js, sem mudar nada).
2. Em *Environment Variables* defina:

| Variável | Valor |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | chave anon |
| `SUPABASE_SERVICE_ROLE_KEY` | chave service_role |
| `CRON_SECRET` | texto longo aleatório (`openssl rand -hex 32`) |
| `NEXT_PUBLIC_SITE_URL` | `https://seu-app.vercel.app` |

   Opcional, `YOUTUBE_API_KEY`: ativa a fonte "YouTube em alta no Brasil" da Comunidade. Crie a chave no Google Cloud (console.cloud.google.com), em *APIs e serviços > Biblioteca > YouTube Data API v3 > Ativar* e depois *Credenciais > Criar credencial > Chave de API* (restrinja a chave à YouTube Data API v3). A cota gratuita é de 10.000 unidades por dia e cada coleta custa 1. Cole a chave **só no campo de variáveis do Vercel**, nunca em chat, commit ou arquivo. Sem ela, a fonte mostra "YOUTUBE_API_KEY não configurada" em Fontes e o resto continua normal. Depois ligue a fonte em Fontes (categoria "Em alta"), ou deixe só o ranking da Comunidade, que lê as fontes "Em alta" para todos.
3. Faça o deploy. O `vercel.json` já agenda a coleta diária às 09:00 UTC (06:00 em Brasília).
4. **Primeira coleta, para não esperar até amanhã**:
   `curl -H "Authorization: Bearer SEU_CRON_SECRET" https://seu-app.vercel.app/api/cron/ingest`
   A resposta lista quantas fontes deram certo e quais falharam.

> Vercel Hobby é para uso não comercial. Se o Pulse virar produto, é preciso o plano Pro.

## Como a recomendação funciona (e o que ela não faz)

- Aprende só com o que a pessoa faz no próprio Pulse nos últimos 60 dias: abrir, assistir (a partir de 20%), curtir, salvar e "não quero ver". Cada sinal pesa menos com o tempo (metade a cada 30 dias).
- Candidatos vêm de quatro origens: parecidos com o que assistiu (palavras e pares de palavras), mais do mesmo canal e da mesma área, assuntos marcados e cerca de 15% de exploração fora do perfil, escolhida de forma estável por dia.
- No final, no máximo 2 itens seguidos da mesma fonte e mistura de tipos no topo. Nada é escondido: só sobe ou desce. A Comunidade mostra tudo.
- Os pesos de recência, afinidade de fonte, interesse e duração andam devagar (um passo curto por dia) conforme o comportamento. O estado fica em `profiles.learned` (migração 0010). Tudo é calculado no próprio servidor, sem serviço externo, e "Limpar o que o Pulse aprendeu" (Conta) volta ao padrão.
- Não faz: "pessoas parecidas com você" (é um app pessoal, não há outras pessoas para comparar) e sinal de "ignorou" (não registramos impressões, só o que a pessoa abriu). Com pouco histórico, vale só o que ela escolheu na pesquisa.

## 3. Telegram (opcional)

1. No Telegram, fale com **@BotFather**, `/newbot`, e guarde o token e o nome de usuário do bot.
2. No Vercel defina `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET` (texto aleatório) e `NEXT_PUBLIC_TELEGRAM_BOT_USERNAME` (sem o @). Faça um novo deploy.
3. Registre o webhook (uma vez):
   ```
   curl "https://api.telegram.org/bot<TOKEN>/setWebhook" \
     --data-urlencode "url=https://seu-app.vercel.app/api/telegram" \
     --data-urlencode "secret_token=<TELEGRAM_WEBHOOK_SECRET>"
   ```
4. No app: Conta > Telegram > Conectar. O briefing chega junto com a coleta diária.

## 4. Render (opcional)

Só se quiser coletar mais de uma vez por dia. Em render.com, *New > Blueprint*, aponte para este repositório (usa `render.yaml`) e preencha `APP_URL` e `CRON_SECRET`. O cron do Render chama `/api/cron/ingest?skip=telegram` a cada 3 horas: coleta, mas não reenvia o briefing do Telegram (esse sai só no cron diário do Vercel).

## 5. Conferir depois do deploy

- [ ] Abrir o site, criar conta, confirmar o e-mail, entrar.
- [ ] Rodar a primeira coleta e ver itens no Início.
- [ ] Fontes: algum item marcado "falhou na última coleta"? Troque/remova a fonte.
- [ ] Tocar um vídeo e um podcast no player; testar minimizar.
- [ ] Biblioteca > Preparar para voo; desligar a internet e abrir a Biblioteca.
- [ ] Conta > gerar um acesso e testar no Cursor.
- [ ] (Telegram) vincular e mandar `/briefing`.

## Diagnóstico rápido

Abra `https://SEU-APP.vercel.app/api/health`. Se aparecer `"status": "ok"`, as variáveis e o banco estão certos. Se aparecer `"atenção"`, a lista `problemas` diz o que falta (só nomes de variáveis, nunca valores).

## MCP por OAuth (opcional)

Clientes MCP (por exemplo o Claude) podem se conectar só com a URL `https://SEU-DOMINIO/api/mcp`: o cliente descobre o servidor de autorização em `/.well-known/oauth-protected-resource`, se registra sozinho, e o usuário entra na conta e autoriza em `/oauth/authorize`. Não é preciso colar token. Exige a migração `0005_oauth.sql` e `SUPABASE_SERVICE_ROLE_KEY`. Defina `NEXT_PUBLIC_SITE_URL` com o endereço público (https) para os metadados saírem corretos atrás de proxy. O código pessoal `pulse_` continua funcionando. Revogação: Conta, Apps conectados.

Ferramentas MCP: `get_briefing`, `get_feed`, `search_library`, `get_item`, `read_article` (lê o texto de uma notícia ou de qualquer página pública; só leitura, 20 por minuto, até 2 MB por página, bloqueia endereços internos mesmo após redirecionamento), `list_preferences`, `list_sources`, `suggest_sources`, `search_podcasts` e, com escrita, `rate_item`, `save_item`, `queue_item` (fila Ver depois), `set_topic`, `remove_topic`, `set_source`, `add_source` e `refresh_now`. Depois de um deploy que muda a lista, reconecte o conector no cliente para ele ver as ferramentas novas.
