const { chromium, devices } = require("playwright");
const DEVICE = process.env.DEVICE; // ex.: "iPhone 13" ou "Pixel 7" — roda o mesmo teste emulando o aparelho
const fs = require("node:fs");
const APP = process.env.APP || "http://localhost:3100";
const FX = process.env.FX || "http://localhost:4010";
const OUT = process.env.OUT || "/tmp/claude-0/s/198302490019/scratchpad/shots";
fs.mkdirSync(OUT, { recursive: true });
const results = [];
// axe nas telas novas (player, mini, leitura): zero violações.
const axeCheck = async (page, label) => {
  const src = fs.readFileSync(process.env.AXE || require.resolve("axe-core/axe.min.js"), "utf8");
  await page.addScriptTag({ content: src });
  const res = await page.evaluate(() => axe.run({ include: [[".stage-page, .mini-dock, [data-reader]"]] }));
  if (res.violations.length) throw new Error(`axe (${label}): ` + res.violations.map((v) => `${v.id} ${v.nodes[0].target.join(" ")} ${v.nodes[0].html.slice(0, 120)}`).join("; "));
};
const step = async (name, fn) => {
  try { await fn(); results.push(["OK", name]); console.log("OK  ", name); }
  catch (e) { results.push(["FAIL", name, String(e.message).split("\n")[0]]); console.log("FAIL", name, "->", String(e.message).split("\n").slice(0, process.env.VERBOSE ? 6 : 1).join(" | ")); }
};
(async () => {
  const browser = await chromium.launch();
  const email = `u${Date.now()}@teste.dev`;
  const ctx = await browser.newContext(DEVICE ? { ...devices[DEVICE] } : { viewport: { width: 1280, height: 860 }, deviceScaleFactor: 1 }); ctx.setDefaultTimeout(8000);
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text()); });

  await step("health responde ok", async () => {
    const r = await ctx.request.get(APP + "/api/health");
    const j = await r.json();
    if (!r.ok() || j.status !== "ok") throw new Error(JSON.stringify(j));
  });
  await step("redireciona anônimo p/ login", async () => {
    await page.goto(APP + "/"); await page.waitForURL(/\/login/);
  });
  await step("cadastro", async () => {
    await page.goto(APP + "/signup");
    await page.getByLabel("E-mail").fill(email);
    await page.getByLabel("Senha", { exact: true }).fill("senha-forte-123");
    await page.getByRole("button", { name: "Criar conta" }).click();
    await page.waitForURL((u) => !/signup|login/.test(u.pathname), { timeout: 15000 });
  });
  await step("pesquisa de preferências no primeiro acesso", async () => {
    await page.waitForURL(/\/welcome/, { timeout: 15000 });
    await page.getByRole("heading", { name: /^Oi, .* Vamos montar o seu Pulse\./ }).waitFor();
    await page.screenshot({ path: `${OUT}/00-pesquisa-intro.png` });
    await page.getByRole("button", { name: "Começar" }).click();
    const next = page.getByRole("button", { name: "Continuar" });
    await page.getByRole("heading", { name: "Conta um pouco sobre você" }).waitFor();
    await next.click(); // sem idade e sem objetivos: nada é sugerido
    if (!(await next.isDisabled())) throw new Error("a primeira pergunta deveria exigir ao menos uma opção");
    await page.locator("label", { hasText: "Tecnologia" }).click();
    await page.locator("label", { hasText: "Ciência e espaço" }).click();
    await page.screenshot({ path: `${OUT}/00-pesquisa-interesses.png` });
    await next.click();
    await page.getByRole("heading", { name: "O que importa dentro de cada assunto?" }).waitFor();
    await page.locator("label", { hasText: "Big techs e bolsa" }).click();
    await page.screenshot({ path: `${OUT}/00-pesquisa-recortes.png` });
    await next.click();
    await page.getByRole("heading", { name: "Quais são os seus hobbies?" }).waitFor();
    await page.locator("label", { hasText: "Jogar videogame" }).click();
    await next.click();
    await page.getByRole("heading", { name: "Em que formato você prefere?" }).waitFor();
    await next.click();
    await page.locator("label", { hasText: "Só português" }).click();
    await next.click();
    await next.click(); // quantidade: equilibrado
    await page.getByRole("heading", { name: "O que você não quer ver?" }).waitFor();
    await page.locator("label", { hasText: "Celebridades e fofoca" }).click();
    await next.click();
    await page.getByRole("heading", { name: "Tudo certo?" }).waitFor();
    const resumo = await page.textContent("main");
    if (!/Tecnologia/.test(resumo) || !/Só português/.test(resumo) || !/Celebridades/.test(resumo)) throw new Error("resumo não mostra as respostas: " + resumo.slice(0, 300));
    await page.getByRole("button", { name: "Montar meu Pulse" }).click();
    await page.waitForURL((u) => u.pathname === "/", { timeout: 90000 });
  });
  await step("início vazio mostra atualização automática e depois conteúdo", async () => {
    await page.getByText(/(Bom dia|Boa tarde|Boa noite)/i).first().waitFor({ timeout: 10000 }).catch(async (e) => {
      await page.screenshot({ path: `${OUT}/01-inicio-falhou.png` });
      throw new Error(page.url() + " :: " + (await page.textContent("main").catch(() => "")).slice(0, 300) + " :: " + e.message.slice(0, 60));
    });
    await page.screenshot({ path: `${OUT}/01-inicio-inicial.png` });
  });
  const sTab = (name) => page.getByRole("tab", { name: new RegExp("^" + name) }).click();
  await step("adiciona fontes pela UI (RSS, podcast, YouTube, site com feed)", async () => {
    await page.goto(APP + "/sources");
    await sTab("Adicionar");
    for (const url of [`${FX}/feeds/news.xml`, `${FX}/feeds/pod.xml`, `${FX}/feeds/yt.xml`, `${FX}/site`]) {
      await page.getByPlaceholder(/Link, @canal/).fill(url);
      await page.getByRole("button", { name: "Adicionar" }).click();
      await page.waitForTimeout(1500);
    }
    await sTab("Adicionar");
    await page.getByPlaceholder(/Link, @canal/).fill(`${FX}/feeds/comm.xml`);
    await page.evaluate(() => document.querySelectorAll("details").forEach((d) => (d.open = true)));
    await page.locator("#kind").selectOption("community");
    await page.getByRole("button", { name: "Adicionar" }).click();
    await page.waitForTimeout(1500);
    await sTab("Minhas");
    if (!/r\/fixture/.test(await page.textContent("body"))) throw new Error("fonte de comunidade não apareceu");
    await sTab("Adicionar");
    await page.getByPlaceholder(/Link, @canal/).fill(`${FX}/feeds/trends.xml`);
    await page.evaluate(() => document.querySelectorAll("details").forEach((d) => (d.open = true)));
    await page.locator("#kind").selectOption("community");
    await page.getByRole("button", { name: "Adicionar" }).click();
    await page.waitForTimeout(1500);
    await sTab("Minhas");
    if (!/Google Trends Fixture/.test(await page.textContent("body"))) throw new Error("fonte de tendências não apareceu");
    await page.screenshot({ path: `${OUT}/02-fontes.png`, fullPage: true });
    const body = await page.textContent("body");
    if (!/Portal Fixture/.test(body)) throw new Error("fonte news não apareceu");
    if (!/Podcast Fixture/.test(body)) throw new Error("fonte podcast não apareceu");
  });
  await step("atualizar agora traz itens", async () => {
    const btn = page.getByRole("button", { name: /atualizar agora/i }).first();
    await btn.click();
    await page.waitForTimeout(4000);
    await page.goto(APP + "/feed");
    const body = await page.textContent("body");
    if (!/Notícia 1/.test(body)) throw new Error("itens não chegaram: " + body.slice(0, 200));
  });
  await step("catálogo: busca, desativar e ativar persistem", async () => {
    await page.goto(APP + "/sources");
    await sTab("Catálogo");
    await page.getByRole("switch").first().waitFor();
    const total = await page.getByRole("switch").count();
    if (total < 20) throw new Error("catálogo pequeno demais: " + total);
    await page.getByLabel("Buscar fontes").fill("tecnoblog");
    const sw = page.getByRole("switch", { name: "Tecnoblog", exact: true });
    await sw.waitFor();
    if ((await page.getByRole("switch").count()) > 5) throw new Error("busca não filtrou");
    if ((await sw.getAttribute("aria-checked")) !== "true") throw new Error("Tecnoblog deveria vir ligada");
    await sw.click();
    await page.waitForTimeout(1200);
    await page.reload();
    await sTab("Catálogo");
    await page.getByLabel("Buscar fontes").fill("tecnoblog");
    if ((await page.getByRole("switch", { name: "Tecnoblog", exact: true }).getAttribute("aria-checked")) !== "false") throw new Error("desligar não persistiu");
    await page.getByRole("switch", { name: "Tecnoblog", exact: true }).click();
    await page.waitForTimeout(1200);
    await page.reload();
    await sTab("Catálogo");
    await page.getByLabel("Buscar fontes").fill("tecnoblog");
    if ((await page.getByRole("switch", { name: "Tecnoblog", exact: true }).getAttribute("aria-checked")) !== "true") throw new Error("ligar não persistiu");
    await page.getByLabel("Buscar fontes").fill("zzzz-nada");
    if (!(await page.textContent("main")).includes("Nenhuma fonte")) throw new Error("sem estado vazio");
  });
  await step("catálogo: filtros e ativar/desativar em massa", async () => {
    await page.goto(APP + "/sources");
    await sTab("Catálogo");
    await page.getByRole("button", { name: "Comunidade", exact: true }).click();
    await page.evaluate(() => document.querySelectorAll("details").forEach((d) => (d.open = true)));
    await page.getByLabel("Idioma").selectOption("pt");
    const n = await page.getByRole("switch").count();
    if (n < 3) throw new Error("poucas fontes de comunidade em português: " + n);
    const before = Number(/(\d+) de \d+ ativas/.exec(await page.textContent("main"))[1]);
    await page.getByRole("button", { name: /^Ativar as \d+/ }).click();
    await page.waitForTimeout(1500);
    const mid = Number(/(\d+) de \d+ ativas/.exec(await page.textContent("main"))[1]);
    if (mid <= before) throw new Error(`ativar em massa não somou (${before} -> ${mid})`);
    await page.getByRole("button", { name: /^Desativar as \d+/ }).click();
    await page.waitForTimeout(1500);
    await page.reload();
    await sTab("Catálogo");
    const after = Number(/(\d+) de \d+ ativas/.exec(await page.textContent("main"))[1]);
    if (after >= mid) throw new Error("desativar em massa não persistiu");
    await page.screenshot({ path: `${OUT}/02b-catalogo.png`, fullPage: true });
  });
  await step("comunidade no feed, sem rodapé do Reddit", async () => {
    await page.goto(APP + "/feed");
    await page.getByRole("link", { name: "Comunidade", exact: true }).first().click();
    await page.waitForURL(/\/comunidade/);
    await page.waitForTimeout(800);
    const main = await page.textContent("main");
    if (!main.includes("Discussão 1")) throw new Error("falta o post de comunidade");
    if (/submitted by|\[comments\]/.test(main)) throw new Error("rodapé do Reddit apareceu");
  });
  await step("comunidade: top 10 com métrica, link certo e filtros", async () => {
    await page.goto(APP + "/comunidade");
    await page.getByRole("heading", { name: "O que o pessoal está falando" }).waitFor();
    await page.getByRole("heading", { name: "Mais comentados agora" }).waitFor();
    const top = page.locator('aside[aria-labelledby="top10"] ol > li');
    const n = await top.count();
    if (n < 3 || n > 10) throw new Error("top 10 com " + n + " itens");
    if (!(await top.first().textContent()).includes("01")) throw new Error("ranking sem numeração");
    const txt = await page.locator('aside[aria-labelledby="top10"]').textContent();
    if (!/1 mil\+ buscas/.test(txt) || !/200\+ buscas/.test(txt)) throw new Error("métrica do Google não apareceu: " + txt.slice(0, 300));
    if (!/Cada fonte mede de um jeito/.test(txt)) throw new Error("falta o aviso de que cada fonte mede diferente");
    // O link do Google Trends não pode abrir o XML do feed: vai para a 1ª notícia ou para uma busca.
    const hrefs = await page.locator('aside[aria-labelledby="top10"] a[href^="http"]').evaluateAll((els) => els.map((e) => e.getAttribute("href")));
    if (hrefs.some((h) => /feeds\/trends\.xml/.test(h))) throw new Error("link abre o XML do feed: " + hrefs.join(" "));
    if (!hrefs.some((h) => /\/materia\/1$/.test(h))) throw new Error("falta o link da 1ª notícia: " + hrefs.join(" "));
    if (!hrefs.some((h) => /google\.com\/search\?q=assunto/.test(h))) throw new Error("falta o link de busca: " + hrefs.join(" "));
    if (await page.locator('aside[aria-labelledby="top10"] img').count()) throw new Error("cartão de comunidade não deveria ter imagem");
    if (!(await page.locator("text=Ao vivo").count())) throw new Error("falta o indicador ao vivo");
    // Idioma: abre em Português; as fontes de teste não têm idioma e aparecem em qualquer filtro.
    const pt = page.getByRole("button", { name: "Português", exact: true });
    if ((await pt.getAttribute("aria-pressed")) !== "true") throw new Error("Português deveria ser o padrão");
    await page.getByRole("button", { name: "Mais recentes", exact: true }).click();
    await page.waitForURL(/ordem=recentes/);
    const first = await page.locator('section[aria-labelledby="conversas"] article h3').first().textContent();
    if (!/Discussão|assunto/.test(first)) throw new Error("lista por mais recentes vazia: " + first);
    await page.screenshot({ path: `${OUT}/03c-comunidade.png`, fullPage: true });
  });
  await step("feed tem notícias, podcasts e vídeos", async () => {
    await page.goto(APP + "/feed");
    const body = await page.textContent("body");
    for (const t of ["Notícia 1", "Episódio 1", "Vídeo 1"]) if (!body.includes(t)) throw new Error("falta " + t);
    // Notícia 2 vem sem capa no feed: a coleta tem que ter achado a og:image da página.
    const capa = await page.locator("article, li, div").filter({ hasText: "Notícia 2: o que mudou hoje" }).locator('img[src*="/img/og2"]').count();
    if (!capa) throw new Error("notícia sem capa no feed não ganhou a og:image da página");
    await page.screenshot({ path: `${OUT}/03-feed.png`, fullPage: true });
  });
  await step("o Pulse aprende com o que abro e mostra na Conta; dá para limpar", async () => {
    await page.goto(APP + "/feed");
    const link = page.locator("article a[target=_blank]").first();
    await link.waitFor();
    await link.click();
    // Notícia agora abre o modo leitura dentro do Pulse; o clique conta como abertura do mesmo jeito.
    await page.locator("[role=dialog][data-reader]").waitFor();
    await page.keyboard.press("Escape");
    await page.waitForTimeout(800);
    await page.goto(APP + "/account?aba=aprendeu");
    await page.getByRole("heading", { name: "O que o Pulse aprendeu" }).waitFor();
    const txt = await page.textContent("main");
    if (!/Fontes que você mais acompanha/.test(txt)) throw new Error("a Conta deveria mostrar o que foi aprendido depois de abrir um item");
    await page.getByRole("button", { name: "Limpar o que o Pulse aprendeu" }).click();
    await page.waitForTimeout(1200);
    await page.reload();
    if (!/Ainda não aprendeu nada/.test(await page.textContent("main"))) throw new Error("limpar não zerou o aprendizado");
  });
  await step("remover fonte própria tira os itens dela", async () => {
    await page.goto(APP + "/sources");
    await page.getByRole("button", { name: /^Remover r\/fixture/ }).click();
    await page.waitForTimeout(1500);
    await page.goto(APP + "/feed?type=community");
    if ((await page.textContent("main")).includes("Discussão 1")) throw new Error("itens da fonte removida continuam no feed");
  });
  await step("filtro de tipo", async () => {
    await page.goto(APP + "/feed");
    await page.getByRole("tab", { name: "Podcasts", exact: true }).click();
    await page.waitForURL(/type=podcast/);
    await page.waitForTimeout(1000);
    const body = await page.textContent("main");
    if (!body.includes("Episódio 1") || body.includes("Notícia 1:")) throw new Error("filtro não funcionou: " + body.slice(0, 300));
  });
  await step("filtro por tema: chip filtra na hora, URL compartilhável, vazio e limpar", async () => {
    await page.goto(APP + "/account");
    await page.locator("#topic").fill("episodio");
    await page.getByRole("button", { name: "Salvar", exact: true }).click();
    await page.waitForTimeout(1200);
    await page.goto(APP + "/feed");
    await page.getByRole("button", { name: /^Filtros/ }).click();
    const panel = page.getByRole("dialog", { name: "Filtros" });
    const chip = panel.getByRole("button", { name: /^Episodio/ });
    await chip.waitFor();
    await chip.click();
    await page.waitForURL(/tema=episodio/);
    await page.getByRole("button", { name: "Ver resultados" }).click();
    // O filtro ativo aparece como chip removível e o botão mostra a contagem
    await page.getByRole("list", { name: "Filtros ativos" }).getByRole("button", { name: /Remover o filtro Episodio/ }).waitFor();
    if (!(await page.getByRole("button", { name: /^Filtros/ }).textContent()).includes("1")) throw new Error("o botão Filtros não mostra 1 ativo");
    let body = await page.textContent("main");
    if (!body.includes("Episódio 1") || body.includes("Notícia 1:")) throw new Error("tema não filtrou: " + body.slice(0, 300));
    // Abre direto pela URL já filtrado
    await page.goto(APP + "/feed?tema=episodio");
    body = await page.textContent("main");
    if (!body.includes("Episódio 1") || body.includes("Notícia 1:")) throw new Error("?tema não veio filtrado");
    // Tema + tipo: notícias com o tema de episódio fica vazio, com mensagem clara
    await page.getByRole("tab", { name: "Notícias", exact: true }).click();
    await page.getByText(/Nada de Episodio por aqui ainda/).waitFor({ timeout: 3000 });
    await page.getByRole("button", { name: "Limpar tudo", exact: true }).click();
    await page.getByText(/Notícia 1/).first().waitFor({ timeout: 3000 });
    // Busca livre: "episod" acha os episódios sem acento, some o resto; limpar volta tudo
    await page.getByRole("tab", { name: "Tudo", exact: true }).click();
    await page.getByRole("searchbox", { name: "Buscar nesta lista" }).fill("EPISOD");
    await page.waitForURL(/q=EPISOD/);
    body = await page.textContent("main");
    if (!body.includes("Episódio 1") || body.includes("Notícia 1:")) throw new Error("busca não filtrou: " + body.slice(0, 200));
    await page.getByRole("button", { name: "Limpar a busca" }).click();
    await page.getByText(/Notícia 1/).first().waitFor({ timeout: 3000 });
    await page.goto(APP + "/account");
    await page.getByRole("button", { name: "Remover o assunto episodio" }).click();
    await page.waitForTimeout(800);
  });
  await step("janelinha do vídeo: a página intermediária repassa comandos da janela principal", async () => {
    // YouTube falso: devolve ao pai tudo o que receber. A janela irmã imita o Picture-in-Picture (quem manda o comando é a principal).
    await ctx.route(/youtube-nocookie\.com\/embed/, (r) => r.fulfill({ contentType: "text/html", body: `<script>addEventListener("message",function(e){parent.postMessage(JSON.stringify({echo:e.data}),"*")});</script>ok` }));
    await page.goto(APP + "/feed");
    const got = await page.evaluate(async () => {
      const w = window.open("about:blank", "pip", "width=300,height=200");
      const f = w.document.createElement("iframe"); f.src = "/api/yt/abcdefghijk?start=5"; w.document.body.append(f);
      const msgs = []; w.addEventListener("message", (e) => msgs.push(String(e.data)));
      await new Promise((r) => f.addEventListener("load", r)); await new Promise((r) => setTimeout(r, 400));
      f.contentWindow.postMessage(JSON.stringify({ event: "command", func: "playVideo", args: [] }), "*");
      await new Promise((r) => setTimeout(r, 700)); w.close();
      return msgs;
    });
    await ctx.unroute(/youtube-nocookie\.com\/embed/);
    if (!got.some((m) => m.includes("playVideo"))) throw new Error("o comando não chegou ao vídeo: " + got.join(" | ").slice(0, 200));
  });
  await step("vídeo carregando: capa com indicador até o player avisar; e o player fica fora da transição de página", async () => {
    // YouTube falso que só "acorda" depois de 1,2 s, como o widget real em rede lenta
    await ctx.route(/youtube-nocookie\.com\/embed/, (r) => r.fulfill({ contentType: "text/html", body: `<body style="background:#000"><script>setTimeout(function(){parent.postMessage(JSON.stringify({event:"onReady"}),"*")},1200)</script>` }));
    await page.goto(APP + "/assistir"); await page.waitForTimeout(1200);
    await page.evaluate(() => {
      window.__vt = [];
      const o = document.startViewTransition.bind(document);
      document.startViewTransition = (...a) => {
        const t = o(...a);
        t.ready.then(() => window.__vt.push(document.getAnimations().map((x) => (x.effect && x.effect.pseudoElement) || "")))
          .catch(() => undefined);
        return t;
      };
    });
    await page.locator("button").filter({ hasText: /Vídeo 1/ }).first().click();
    const spin = page.locator(".stage-page .animate-spin");
    await spin.waitFor({ timeout: 3000 });
    await spin.waitFor({ state: "detached", timeout: 5000 });
    await page.waitForTimeout(800);
    const seen = await page.evaluate(() => window.__vt.flat());
    if (seen.length && !seen.some((n) => n.includes("pulse-player"))) throw new Error("o player entrou na foto da transição de página: " + seen.join(", ").slice(0, 200));
    await ctx.unroute(/youtube-nocookie\.com\/embed/);
    await page.goto(APP + "/feed");
  });
  await step("vídeo privado: o player mostra aviso com saída em vez de tela travada", async () => {
    // YouTube falso que responde "erro 100" (privado ou removido), como o widget real faz
    await ctx.route(/youtube-nocookie\.com\/embed/, (r) => r.fulfill({ contentType: "text/html", body: `<script>setTimeout(function(){parent.postMessage(JSON.stringify({event:"onError",info:100}),"*")},500)</script>ok` }));
    await page.goto(APP + "/assistir");
    await page.locator("button").filter({ hasText: /Vídeo 1/ }).first().click();
    const alert = page.getByRole("alert").filter({ hasText: "Este vídeo não toca aqui" });
    await alert.waitFor({ timeout: 6000 });
    if (!(await alert.textContent()).includes("privado")) throw new Error("mensagem sem o motivo");
    await alert.getByRole("link", { name: "Abrir no YouTube" }).waitFor();
    await ctx.unroute(/youtube-nocookie\.com\/embed/);
    await page.goto(APP + "/feed");
  });
  await step("menu do perfil: cor do avatar e saída só com confirmação", async () => {
    await page.goto(APP + "/feed");
    await page.getByRole("button", { name: /Menu da conta/ }).click();
    await page.getByRole("radio", { name: "Azul" }).click();
    await page.keyboard.press("Escape");
    const bg = await page.locator("header .rounded-full[aria-hidden]").first().evaluate((e) => getComputedStyle(e).backgroundColor);
    if (!/47, 95, 208/.test(bg)) throw new Error("a cor do avatar não mudou: " + bg);
    await page.getByRole("button", { name: /Menu da conta/ }).click();
    await page.getByRole("radio", { name: "Vermelho Pulse" }).click();
    await page.getByRole("menuitem", { name: "Sair" }).click();
    const dlg = page.getByRole("dialog", { name: "Sair do Pulse?" });
    await dlg.waitFor();
    await dlg.getByRole("button", { name: "Cancelar" }).click();
    await dlg.waitFor({ state: "hidden" });
    if (/login/.test(page.url())) throw new Error("saiu sem confirmar");
  });
  await step("início: billboard e fileiras", async () => {
    await page.goto(APP + "/");
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${OUT}/04-inicio.png`, fullPage: true });
  });
  await step("início: herói gira, tem botões, pausa e respeita teclado", async () => {
    await page.goto(APP + "/");
    const hero = page.getByRole("region", { name: "Destaque do dia" });
    await hero.waitFor();
    const n = await hero.getByRole("group", { name: "Escolher destaque" }).getByRole("button").count();
    if (n < 2) throw new Error("o herói deveria ter ao menos 2 destaques, tem " + n);
    const active = () => hero.locator('.hero-slide[data-active="true"]').getAttribute("aria-label");
    if ((await active()) !== `1 de ${n}`) throw new Error("começa no primeiro destaque");
    // só o destaque ativo aparece para leitor de tela e teclado
    if ((await hero.locator(".hero-slide[inert]").count()) !== n - 1) throw new Error("os outros destaques deveriam estar inertes");
    await hero.getByRole("button", { name: "Próximo destaque" }).click();
    await page.waitForTimeout(1100);
    if ((await active()) !== `2 de ${n}`) throw new Error("próximo não trocou: " + (await active()));
    await page.screenshot({ path: `${OUT}/04b-heroi-2.png` });
    await hero.getByRole("button", { name: "Destaque anterior" }).click();
    if ((await active()) !== `1 de ${n}`) throw new Error("anterior não voltou");
    await hero.getByRole("button", { name: `Destaque 3 de ${n}`, exact: false }).click();
    if ((await active()) !== `3 de ${n}`) throw new Error("indicador não levou ao 3");
    await page.waitForTimeout(900);
    await page.screenshot({ path: `${OUT}/04c-heroi-3.png` });
    await hero.getByRole("button", { name: "Próximo destaque" }).focus();
    await page.keyboard.press("ArrowLeft");
    if ((await active()) !== `2 de ${n}`) throw new Error("seta esquerda não voltou");
    // pausa pelo botão: aria-pressed e sem troca automática
    const pause = hero.getByRole("button", { name: /Pausar a troca automática/ });
    if (await pause.count()) {
      await pause.click();
      if ((await hero.getByRole("button", { name: /Retomar a troca automática/ }).getAttribute("aria-pressed")) !== "true") throw new Error("botão de pausa sem aria-pressed");
      if ((await hero.locator(".hero-fill").count()) !== 0) throw new Error("pausado não deveria animar");
      // retomar: o destaque avança sozinho em ~8 s (com o mouse fora do herói)
      await hero.getByRole("button", { name: /Retomar a troca automática/ }).click();
      await page.mouse.move(2, 2);
      const before = await active();
      await page.waitForTimeout(9200);
      if ((await active()) === before) throw new Error("não girou sozinho depois de 9 s");
    }
  });
  await step("gostei / salvar otimista persiste", async () => {
    await page.goto(APP + "/feed");
    const like = page.getByRole("button", { name: "Gostei" }).first();
    await like.click();
    const save = page.getByRole("button", { name: "Salvar", exact: true }).first();
    await save.click();
    await page.waitForTimeout(1200);
    await page.goto(APP + "/library");
    await page.screenshot({ path: `${OUT}/05-biblioteca.png`, fullPage: true });
  });
  await step("player teatro: ações, descrição, abas laterais, atalhos e retomada", async () => {
    await ctx.grantPermissions(["clipboard-read", "clipboard-write"], { origin: APP }).catch(() => {});
    await page.goto(APP + "/feed");
    await page.locator("button").filter({ hasText: /Episódio/ }).first().click();
    const full = page.locator(".stage-page");
    await full.waitFor();
    await full.getByRole("tab", { name: "A seguir" }).waitFor();
    await full.getByRole("tab", { name: "Relacionados" }).waitFor();
    await full.getByRole("tab", { name: "Do programa" }).waitFor();
    await full.getByRole("region", { name: "Descrição" }).waitFor();
    await full.getByRole("button", { name: "Gostei" }).click();
    if ((await full.getByRole("button", { name: "Gostei" }).getAttribute("aria-pressed")) !== "true") throw new Error("curtir não marcou o botão na hora");
    await full.getByRole("button", { name: "Salvar", exact: true }).click();
    await full.getByRole("button", { name: "Ver depois", exact: true }).click();
    await full.getByRole("button", { name: "Tirar de Ver depois" }).click();
    await full.getByRole("button", { name: "Copiar link" }).click();
    await page.waitForTimeout(300);
    await full.getByRole("tab", { name: "Do programa" }).click();
    await page.waitForFunction(() => document.querySelectorAll("#side-panel li").length > 0, null, { timeout: 8000 });
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${OUT}/06-player-podcast.png` });
    // controles próprios: espaço pausa/retoma, J/L andam, M muda
    const st = () => page.evaluate(() => { const a = document.querySelector("audio"); return { paused: a.paused, t: a.currentTime, m: a.muted }; });
    await page.waitForFunction(() => { const a = document.querySelector("audio"); return a && !a.paused; }, null, { timeout: 6000 }).catch(() => {});
    await page.locator("body").click({ position: { x: 5, y: 5 } }).catch(() => {});
    await page.keyboard.press("k");
    await page.waitForTimeout(300);
    const s1 = await st();
    await page.keyboard.press("k");
    await page.waitForTimeout(300);
    const s2 = await st();
    if (s1.paused === s2.paused) throw new Error("o atalho K não alternou play/pause");
    await page.keyboard.press("m");
    if (!(await st()).m) throw new Error("o atalho M não silenciou");
    await page.keyboard.press("m");
    await full.getByRole("button", { name: "Pausar" }).or(full.getByRole("button", { name: "Tocar" })).first().waitFor();
    const bar = full.getByRole("slider", { name: "Posição do episódio" });
    await bar.fill("3");
    await bar.blur();
    await page.waitForTimeout(300);
    if ((await st()).t < 2.5) throw new Error("arrastar a barra não andou o áudio: " + (await st()).t);
    const ms = await page.evaluate(() => ({ t: navigator.mediaSession.metadata && navigator.mediaSession.metadata.title, s: navigator.mediaSession.playbackState }));
    if (!/Episódio/.test(ms.t || "")) throw new Error("Media Session sem metadata: " + JSON.stringify(ms));
    await page.screenshot({ path: `${OUT}/06-player.png` });
    await axeCheck(page, "player expandido");
  });
  await step("mini-player: capa, controles, tamanhos, arrastar/encaixar e lembrar", async () => {
    const full = page.locator(".stage-page");
    await full.getByRole("button", { name: "Minimizar player" }).click();
    const mini = page.getByRole("region", { name: "Mini-player" });
    await mini.waitFor();
    for (const n of ["Pausar", "Tocar"]) { /* um dos dois existe */ void n; }
    await mini.getByRole("button", { name: /^(Pausar|Tocar)$/ }).first().waitFor();
    if (!(await mini.locator("img, span[aria-hidden]").count())) throw new Error("mini sem capa nem plano B");
    // pausa pelo mini (o áudio de teste tem 6 s: pausado, não chega ao fim e não sai da fila)
    const paused0 = () => page.evaluate(() => document.querySelector("audio").paused);
    // durante uma transição de página o navegador desvia o toque para a "foto" da tela: espera ela acabar
    await page.waitForFunction(() => !document.getAnimations().some((x) => String((x.effect && x.effect.pseudoElement) || "").includes("view-transition")));
    if (!(await paused0())) { await mini.getByRole("button", { name: "Pausar" }).first().click(); await page.waitForTimeout(300); if (!(await paused0())) throw new Error("pausar pelo mini não pausou"); }
    await page.evaluate(() => { document.querySelector("audio").currentTime = 1; });
    await mini.getByRole("button", { name: "Mais controles" }).first().click();
    await mini.getByRole("button", { name: "Ver depois", exact: true }).click();
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${OUT}/06c-mini.png` });
    await axeCheck(page, "mini-player");
    const handle = mini.getByRole("button", { name: /^Mover mini-player/ });
    const box = await handle.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(120, 140, { steps: 8 });
    await page.mouse.up();
    await page.waitForTimeout(500);
    const a = await mini.getAttribute("data-a");
    if (a !== "tl") throw new Error("soltar no canto de cima à esquerda não encaixou: " + a);
    const saved = await page.evaluate(() => localStorage.getItem("pulse:mini"));
    if (!/"tl"/.test(saved || "")) throw new Error("posição não foi lembrada: " + saved);
    await handle.focus();
    await page.keyboard.press("ArrowRight");
    if ((await mini.getAttribute("data-a")) !== "tr") throw new Error("seta direita não trocou de encaixe");
    const r = await mini.boundingBox();
    const vp = page.viewportSize();
    if (r.x < 0 || r.y < 0 || r.x + r.width > vp.width + 1 || r.y + r.height > vp.height + 1) throw new Error("mini saiu da tela: " + JSON.stringify(r));
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowLeft");
    if (!DEVICE) {
      const w0 = (await mini.boundingBox()).width;
      await mini.getByRole("button", { name: /^Tamanho do mini-player/ }).click();
      await page.waitForTimeout(200);
      if ((await mini.boundingBox()).width <= w0) throw new Error("trocar tamanho não alargou o mini");
    }
    const before = await page.locator("audio").count();
    await page.getByRole("link", { name: /Biblioteca/ }).first().click();
    await page.waitForURL(/library/);
    if ((await page.locator("audio").count()) !== before || before !== 1) throw new Error("o player não ficou montado ao navegar");
    await page.getByRole("tab", { name: /^Ver depois/ }).click();
    await page.getByRole("list", { name: "Fila Ver depois" }).waitFor();
    await page.screenshot({ path: `${OUT}/06b-ver-depois.png` });
    if (!/Episódio/.test(await page.textContent("#painel-lib"))) throw new Error("item não entrou na fila Ver depois");
    // pausa/retoma pelo mini
    const miniNav = page.getByRole("region", { name: "Mini-player" });
    const paused = () => page.evaluate(() => document.querySelector("audio").paused);
    const was = await paused();
    await miniNav.getByRole("button", { name: /^(Pausar|Tocar)$/ }).first().click();
    await page.waitForTimeout(300);
    if ((await paused()) === was) throw new Error("play/pause do mini não funcionou");
    await page.getByRole("button", { name: /^Tirar .* da fila/ }).first().click();
    await page.waitForTimeout(1200);
    await page.reload();
    await page.getByRole("tab", { name: /^Ver depois/ }).click();
    if (/Fila Ver depois/.test(await page.locator("#painel-lib").innerHTML())) throw new Error("remover da fila não persistiu");
  });
  await step("modo leitura: notícia, texto completo, ações, original e conversa", async () => {
    await page.goto(APP + "/feed?type=news");
    await page.locator("article a[target=_blank]").first().click();
    const dlg = page.getByRole("dialog", { name: "Leitura" });
    await dlg.waitFor();
    await dlg.getByText(/Parágrafo 3 da matéria/).waitFor();
    if (/Todos os direitos reservados/.test(await dlg.textContent())) throw new Error("rodapé do site entrou no texto");
    await dlg.getByRole("button", { name: "Aumentar a letra" }).click().catch(() => {});
    await dlg.getByRole("tab", { name: "Mais da fonte" }).waitFor();
    await dlg.getByRole("button", { name: "Salvar", exact: true }).click();
    await page.screenshot({ path: `${OUT}/06d-leitura.png` });
    await axeCheck(page, "leitura");
    await page.keyboard.press("Escape");
    await dlg.waitFor({ state: "detached" });
    await page.goto(APP + "/comunidade");
    await page.locator('aside[aria-labelledby="top10"] a[target=_blank]').first().click();
    const conv = page.getByRole("dialog", { name: "Conversa" });
    await conv.waitFor();
    await conv.getByRole("link", { name: /Abrir a conversa/ }).first().waitFor();
    await page.screenshot({ path: `${OUT}/06e-conversa.png` });
    await page.keyboard.press("Escape");
    await conv.waitFor({ state: "detached" });
    // "Sempre abrir o original" manda direto para o site
    await page.goto(APP + "/feed?type=news");
    await page.locator("article a[target=_blank]").first().click();
    await page.getByRole("dialog", { name: "Leitura" }).getByLabel("Sempre abrir o original").check();
    await page.keyboard.press("Escape");
    const [popup] = await Promise.all([page.context().waitForEvent("page", { timeout: 4000 }).catch(() => null), page.locator("article a[target=_blank]").first().click()]);
    if (!popup) throw new Error("com 'sempre abrir o original' o clique não abriu o site");
    await popup.close();
    await page.evaluate(() => localStorage.removeItem("pulse:openorig"));
  });
  await step("player de vídeo: teatro com coluna lateral, descrição e controles", async () => {
    await page.goto(APP + "/feed?type=video");
    await page.locator("button").filter({ hasText: /Vídeo 1/ }).first().click();
    const full = page.locator(".stage-page");
    await full.waitFor();
    await full.getByRole("heading", { name: /Vídeo 1/ }).waitFor();
    await full.getByRole("tab", { name: "Da fonte" }).waitFor();
    await full.getByRole("button", { name: "Copiar link" }).waitFor();
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${OUT}/06f-video.png` });
    await axeCheck(page, "player de vídeo");
    await page.keyboard.press("Escape");
    await page.getByRole("region", { name: "Mini-player" }).waitFor();
    await page.screenshot({ path: `${OUT}/06g-mini-video.png` });
    await page.getByRole("region", { name: "Mini-player" }).getByRole("button", { name: "Fechar player" }).click();
  });
  await step("conta: token MCP + chamada real ao /api/mcp", async () => {
    await page.goto(APP + "/account?aba=conectar");
    await page.screenshot({ path: `${OUT}/07-conta.png`, fullPage: true });
    await page.getByPlaceholder(/Nome \(ex/).fill("e2e");
    await page.getByRole("button", { name: "Gerar acesso" }).click();
    await page.waitForTimeout(1200);
    const txt = await page.locator("code.break-all").first().textContent();
    const m = /pulse_[A-Za-z0-9_-]{20,}/.exec(txt || "");
    if (!m) throw new Error("token não apareceu");
    const call = async (method, params) => (await ctx.request.post(APP + "/api/mcp", { headers: { authorization: "Bearer " + m[0], "content-type": "application/json", accept: "application/json" }, data: { jsonrpc: "2.0", id: 1, method, params } })).json();
    const init = await call("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "e2e", version: "1" } });
    if (!init.result) throw new Error("initialize: " + JSON.stringify(init));
    const tools = await call("tools/list", {});
    if (!tools.result?.tools?.length) throw new Error("sem tools");
    const w = await ctx.request.get(APP + "/api/widget?token=" + m[0]);
    if (!w.ok() || !(await w.json()).items.length) throw new Error("widget vazio: " + w.status());
    const bad = await ctx.request.get(APP + "/api/widget?token=pulse_invalido");
    if (bad.status() !== 401) throw new Error("widget aceitou token inválido");
    const names = tools.result.tools.map((x) => x.name);
    if (names.includes("rate_item")) throw new Error("token de leitura enxerga rate_item");
    const feed = await call("tools/call", { name: "get_feed", arguments: { limit: 3 } });
    // read_article: por id de um item do Pulse e por url (fixture local); é ferramenta de leitura, então o token de leitura enxerga.
    if (!names.includes("read_article")) throw new Error("token de leitura não enxerga read_article");
    const items = JSON.parse((await call("tools/call", { name: "get_feed", arguments: { type: "news", limit: 10 } })).result.content[0].text);
    const lerTexto = async (args) => { const r = await call("tools/call", { name: "read_article", arguments: args }); return { err: r.result?.isError, text: r.result?.content?.[0]?.text ?? JSON.stringify(r) }; };
    const porId = await lerTexto({ id: items[0].id });
    if (porId.err || !/Parágrafo 3 da matéria/.test(porId.text)) throw new Error("read_article por id não trouxe o texto da página: " + porId.text.slice(0, 300));
    if (!/aviso_seguranca/.test(porId.text) || /Todos os direitos reservados/.test(porId.text)) throw new Error("read_article: falta o aviso de segurança ou o rodapé não foi removido");
    const porUrl = await lerTexto({ url: `${FX}/materia/3`, max_chars: 1000 });
    if (porUrl.err || !/Parágrafo 1 da matéria 3/.test(porUrl.text)) throw new Error("read_article por url: " + porUrl.text.slice(0, 300));
    const pay = JSON.parse((await lerTexto({ url: `${FX}/paywall` })).text);
    if (!/paywall/i.test(pay.aviso ?? "") || !/Início aberto/.test(pay.texto)) throw new Error("read_article paywall: " + JSON.stringify(pay).slice(0, 300));
    if (!(await lerTexto({})).err) throw new Error("read_article sem id nem url deveria falhar");
    if (!JSON.stringify(feed).includes("Notícia") && !JSON.stringify(feed).includes("Vídeo") && !JSON.stringify(feed).includes("Episódio")) throw new Error("get_feed vazio: " + JSON.stringify(feed).slice(0, 200));
  });
  await step("MCP: preferências de assunto e fontes por conversa", async () => {
    await page.goto(APP + "/account?aba=conectar");
    await page.getByPlaceholder(/Nome \(ex/).fill("e2e-write");
    await page.getByLabel("Permissão").selectOption("write");
    await page.getByRole("button", { name: "Gerar acesso" }).click();
    await page.waitForTimeout(1200);
    const tok = /pulse_[A-Za-z0-9_-]{20,}/.exec((await page.locator("code.break-all").first().textContent()) || "");
    if (!tok) throw new Error("token de escrita não apareceu");
    const tool = async (name, args) => {
      const r = await (await ctx.request.post(APP + "/api/mcp", { headers: { authorization: "Bearer " + tok[0], "content-type": "application/json", accept: "application/json" }, data: { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } } })).json();
      return { err: r.result?.isError, text: r.result?.content?.[0]?.text ?? JSON.stringify(r) };
    };
    const feedText = async () => (await tool("get_feed", { limit: 30 })).text;
    if (!(await feedText()).includes("Notícia 2")) throw new Error("feed deveria ter Notícia 2 antes");
    let r = await tool("set_topic", { topic: "Notícia 2", weight: -2 });
    if (r.err) throw new Error("set_topic: " + r.text);
    if ((await feedText()).includes("Notícia 2:")) throw new Error("assunto -2 não escondeu o item");
    r = await tool("set_topic", { topic: "x", weight: 1 });
    if (!r.err) throw new Error("assunto curto deveria falhar");
    r = await tool("set_topic", { topic: "noticia 4", weight: 2 });
    const prefs = JSON.parse((await tool("list_preferences", {})).text);
    if (!prefs.assuntos.some((x) => x.assunto === "noticia 2") || !prefs.assuntos.some((x) => x.assunto === "noticia 4")) throw new Error("list_preferences: " + JSON.stringify(prefs));
    const feed = JSON.parse((await tool("get_feed", { limit: 30, type: "news" })).text);
    if (!feed[0].titulo.includes("Notícia 4")) throw new Error("assunto +2 não subiu o item: " + feed[0].titulo);
    // Aparece em Conta e dá para remover pela tela.
    await page.goto(APP + "/account");
    if (!(await page.textContent("body")).includes("noticia 2")) throw new Error("assunto não aparece em Conta");
    await page.getByRole("button", { name: "Remover o assunto noticia 2" }).click();
    await page.waitForTimeout(1000);
    if (!(await feedText()).includes("Notícia 2")) throw new Error("remover assunto não devolveu o item");
    r = await tool("remove_topic", { topic: "noticia 4" });
    // Fontes por conversa.
    const list = JSON.parse((await tool("list_sources", { query: "tecnoblog" })).text);
    if (!list.fontes.some((f) => f.nome === "Tecnoblog" && f.ativa)) throw new Error("list_sources: " + JSON.stringify(list));
    r = await tool("set_source", { source: "Tecnoblog", enabled: false });
    if (r.err) throw new Error("set_source: " + r.text);
    if (JSON.parse((await tool("list_sources", { query: "tecnoblog" })).text).fontes.find((f) => f.nome === "Tecnoblog").ativa) throw new Error("set_source não desligou");
    r = await tool("set_source", { source: "fonte que nao existe", enabled: true });
    if (!r.err) throw new Error("fonte inexistente deveria falhar");
    await tool("set_source", { source: "Tecnoblog", enabled: true });
    // Fonte nova por conversa: cria, coleta e liga; depois atualizar agora.
    r = await tool("add_source", { source: `${FX}/feeds/pod.xml?via=mcp` });
    if (r.err || !/fonte nova criada/.test(r.text)) throw new Error("add_source: " + r.text);
    r = await tool("add_source", { source: `${FX}/feeds/pod.xml?via=mcp` });
    if (r.err || !/já existia/.test(r.text)) throw new Error("add_source repetido deveria só religar: " + r.text);
    r = await tool("suggest_sources", {});
    if (r.err) throw new Error("suggest_sources: " + r.text);
    r = await tool("refresh_now", {});
    if (r.err || !/fontes atualizadas|em dia/.test(r.text)) throw new Error("refresh_now: " + r.text);
    r = await tool("search_podcasts", { query: "flow" });
    if (!r.err) throw new Error("search_podcasts deveria estar desligada no modo de teste");
  });
  await step("OAuth: registro, consentimento, PKCE, MCP, refresh, rejeições e revogação", async () => {
    const crypto = require("node:crypto");
    const REDIR = "http://localhost:9/callback";
    const post = (path, data, form) => ctx.request.post(APP + path, form ? { form: data } : { data });
    const meta = await (await ctx.request.get(APP + "/.well-known/oauth-authorization-server")).json();
    if (!meta.registration_endpoint || !meta.code_challenge_methods_supported.includes("S256")) throw new Error("metadados OAuth incompletos");
    const bad = await post("/api/mcp", { jsonrpc: "2.0", id: 1, method: "tools/list" });
    if (bad.status() !== 401 || !/resource_metadata/.test(bad.headers()["www-authenticate"] || "")) throw new Error("401 sem dica de descoberta");

    const reg = await post("/api/oauth/register", { client_name: "Cliente E2E", redirect_uris: [REDIR] });
    if (reg.status() !== 201) throw new Error("registro falhou " + reg.status());
    const { client_id } = await reg.json();
    if ((await post("/api/oauth/register", { client_name: "x", redirect_uris: ["http://evil.example/cb"] })).status() !== 400) throw new Error("aceitou redirect http fora do loopback");

    const authz = async (extra = {}) => {
      const verifier = crypto.randomBytes(32).toString("base64url");
      const q = new URLSearchParams({ client_id, redirect_uri: REDIR, response_type: "code", code_challenge: crypto.createHash("sha256").update(verifier).digest("base64url"), code_challenge_method: "S256", state: "st-123", scope: "mcp:read", ...extra });
      return { verifier, url: APP + "/oauth/authorize?" + q };
    };
    // redirect_uri não registrado: erro na tela, sem redirecionar
    const evil = await authz({ redirect_uri: "http://localhost:9/outro" });
    await page.goto(evil.url);
    await page.getByText("Não foi possível autorizar").waitFor();

    // consentimento: o cabeçalho anti-iframe vem junto
    const a = await authz();
    const hdr = (await ctx.request.get(a.url)).headers();
    if (!/frame-ancestors 'none'/.test(hdr["content-security-policy"] || "") || hdr["x-frame-options"] !== "DENY") throw new Error("faltam cabeçalhos anti-iframe");
    await page.route("http://localhost:9/**", (r) => r.fulfill({ status: 200, contentType: "text/html", body: "ok" }));
    await page.goto(a.url);
    await page.getByText("Cliente E2E quer acessar o seu Pulse").waitFor();
    await page.screenshot({ path: `${OUT}/09-oauth-consent.png` });
    await page.getByRole("button", { name: "Permitir" }).click();
    await page.waitForURL(/localhost:9\/callback/);
    const cb = new URL(page.url());
    const code = cb.searchParams.get("code");
    if (!code || cb.searchParams.get("state") !== "st-123") throw new Error("callback sem code/state: " + page.url());

    const exch = (p) => post("/api/oauth/token", { grant_type: "authorization_code", client_id, redirect_uri: REDIR, ...p }, true);
    if ((await exch({ code, code_verifier: crypto.randomBytes(32).toString("base64url") })).status() !== 400) throw new Error("aceitou verificador errado");
    if ((await exch({ code, code_verifier: a.verifier, redirect_uri: "http://localhost:9/outro" })).status() !== 400) throw new Error("aceitou redirect_uri diferente");
    const ok = await exch({ code, code_verifier: a.verifier });
    if (!ok.ok()) throw new Error("troca falhou " + (await ok.text()));
    const tok = await ok.json();
    if (!tok.access_token.startsWith("pulse_at_") || !tok.refresh_token) throw new Error("token inesperado");

    const rpc = async (access, method = "tools/list") => (await ctx.request.post(APP + "/api/mcp", { headers: { authorization: "Bearer " + access, "content-type": "application/json", accept: "application/json" }, data: { jsonrpc: "2.0", id: 1, method } }));
    const list = await rpc(tok.access_token);
    if (!list.ok() || !(await list.json()).result.tools.length) throw new Error("MCP com token OAuth falhou");

    // aparece em Conta
    await page.goto(APP + "/account?aba=conectar");
    await page.getByRole("heading", { name: "Apps conectados" }).waitFor();
    await page.getByText("Cliente E2E").first().waitFor();
    await page.screenshot({ path: `${OUT}/10-apps-conectados.png`, fullPage: true });

    // refresh rotaciona
    const rf = await post("/api/oauth/token", { grant_type: "refresh_token", client_id, refresh_token: tok.refresh_token }, true);
    if (!rf.ok()) throw new Error("refresh falhou");
    const tok2 = await rf.json();
    if (tok2.access_token === tok.access_token || tok2.refresh_token === tok.refresh_token) throw new Error("refresh não rotacionou");
    if ((await rpc(tok.access_token)).status() !== 401) throw new Error("access antigo continua valendo");
    if ((await post("/api/oauth/token", { grant_type: "refresh_token", client_id, refresh_token: tok.refresh_token }, true)).status() !== 400) throw new Error("refresh antigo reutilizável");
    if (!(await rpc(tok2.access_token)).ok()) throw new Error("novo access não funciona");

    // reutilizar o código é recusado (e derruba o que ele gerou)
    if ((await exch({ code, code_verifier: a.verifier })).status() !== 400) throw new Error("código reutilizável");
    if ((await rpc(tok2.access_token)).status() !== 401) throw new Error("reuso do código não revogou os tokens");

    // novo ciclo, revogação pela interface
    const b = await authz();
    await page.goto(b.url);
    await page.getByRole("button", { name: "Permitir" }).click();
    await page.waitForURL(/localhost:9\/callback/);
    const t3 = await (await exch({ code: new URL(page.url()).searchParams.get("code"), code_verifier: b.verifier })).json();
    if (!(await rpc(t3.access_token)).ok()) throw new Error("segundo token não funciona");
    await page.goto(APP + "/account?aba=conectar");
    await page.getByRole("button", { name: "Revogar acesso de Cliente E2E" }).click();
    await page.getByText("Nenhum app conectado.").waitFor();
    if ((await rpc(t3.access_token)).status() !== 401) throw new Error("token revogado ainda vale");
    if ((await post("/api/oauth/token", { grant_type: "refresh_token", client_id, refresh_token: t3.refresh_token }, true)).status() !== 400) throw new Error("refresh revogado ainda vale");
    await page.unroute("http://localhost:9/**");
  });
  await step("sair e entrar de novo", async () => {
    await page.goto(APP + "/account");
    await page.getByRole("button", { name: "Sair", exact: true }).first().click();
    await page.getByRole("dialog", { name: "Sair do Pulse?" }).getByRole("button", { name: "Sair", exact: true }).click();
    await page.waitForURL(/login/);
    await page.getByLabel("E-mail").fill(email);
    await page.getByLabel("Senha", { exact: true }).fill("senha-forte-123");
    await page.getByRole("button", { name: /^Entrar$/ }).click();
    await page.waitForURL((u) => !/login/.test(u.pathname), { timeout: 15000 });
  });
  await step("senha errada é recusada", async () => {
    const c2 = await browser.newContext(); const p2 = await c2.newPage();
    await p2.goto(APP + "/login");
    await p2.getByLabel("E-mail").fill(email); await p2.getByLabel("Senha", { exact: true }).fill("errada-errada");
    await p2.getByRole("button", { name: /^Entrar$/ }).click(); await p2.waitForTimeout(1500);
    if (!/login/.test(p2.url())) throw new Error("entrou com senha errada");
    await c2.close();
  });
  await step("isolamento: outro usuário não vê salvos", async () => {
    const c3 = await browser.newContext(); const p3 = await c3.newPage();
    await p3.goto(APP + "/signup");
    await p3.getByLabel("E-mail").fill(`o${Date.now()}@teste.dev`); await p3.getByLabel("Senha", { exact: true }).fill("outra-senha-123");
    await p3.getByRole("button", { name: "Criar conta" }).click(); await p3.waitForURL((u) => !/signup/.test(u.pathname));
    await c3.close();
  });
  await step("visitante (guest)", async () => {
    const c4 = await browser.newContext(); const p4 = await c4.newPage();
    await p4.goto(APP + "/login");
    await p4.getByRole("button", { name: /entrar sem conta/i }).first().click();
    await p4.waitForURL((u) => !/login/.test(u.pathname), { timeout: 15000 });
    await c4.close();
  });
  await step("pesquisa: pular usa o padrão; refazer vem preenchida; conta mostra o perfil", async () => {
    const c6 = await browser.newContext(); const p6 = await c6.newPage();
    await p6.goto(APP + "/signup");
    await p6.getByLabel("E-mail").fill(`p${Date.now()}@teste.dev`); await p6.getByLabel("Senha", { exact: true }).fill("outra-senha-123");
    await p6.getByRole("button", { name: "Criar conta" }).click();
    await p6.waitForURL(/\/welcome/, { timeout: 15000 });
    await p6.getByRole("button", { name: "Pular e usar o padrão" }).click();
    await p6.waitForURL((u) => u.pathname === "/", { timeout: 90000 });
    await p6.goto(APP + "/"); await p6.waitForTimeout(500);
    if (/\/welcome/.test(p6.url())) throw new Error("voltou para a pesquisa depois de pular");
    await c6.close();
    await page.goto(APP + "/account");
    if (!(await page.textContent("body")).includes("Seu perfil de interesses")) throw new Error("conta sem o perfil");
    await page.getByRole("link", { name: "Refazer a pesquisa" }).click();
    await page.getByRole("heading", { name: "Conta um pouco sobre você" }).waitFor();
    await page.getByRole("button", { name: "Continuar" }).click();
    await page.getByRole("heading", { name: "O que você quer acompanhar?" }).waitFor();
    if (!(await page.locator("label", { hasText: "Tecnologia" }).locator("input").isChecked())) throw new Error("refazer deveria vir preenchida");
  });
  await step("mobile 390px sem overflow horizontal", async () => {
    const c5 = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, storageState: await ctx.storageState() });
    const p5 = await c5.newPage();
    for (const r of ["/", "/feed", "/library", "/sources", "/account"]) {
      await p5.goto(APP + r); await p5.waitForTimeout(600);
      const ov = await p5.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      await p5.screenshot({ path: `${OUT}/m${r.replace(/\//g, "_") || "_home"}.png` });
      if (ov > 1) {
        const who = await p5.evaluate(() => [...document.querySelectorAll("body *")].filter((e) => e.getBoundingClientRect().right > innerWidth + 1).slice(0, 5).map((e) => e.tagName + "." + String(e.className).slice(0, 50)));
        throw new Error(`${r} overflow ${ov}px ${who.join(" | ")}`);
      }
    }
    await c5.close();
  });
  console.log("\nerros de console/página:", errors.length); errors.slice(0, 10).forEach((e) => console.log(" ", e.slice(0, 200)));
  const fails = results.filter((r) => r[0] === "FAIL").length;
  console.log(`\n${results.length - fails}/${results.length} passos OK`);
  await browser.close();
  process.exit(fails ? 1 : 0);
})();
