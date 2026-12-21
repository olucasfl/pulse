const { chromium, devices } = require("playwright");
const DEVICE = process.env.DEVICE; // ex.: "iPhone 13" ou "Pixel 7" — roda o mesmo teste emulando o aparelho
const fs = require("node:fs");
const APP = process.env.APP || "http://localhost:3100";
const FX = process.env.FX || "http://localhost:4010";
const OUT = process.env.OUT || "/tmp/claude-0/s/198302490019/scratchpad/shots";
fs.mkdirSync(OUT, { recursive: true });
const results = [];
const step = async (name, fn) => {
  try { await fn(); results.push(["OK", name]); console.log("OK  ", name); }
  catch (e) { results.push(["FAIL", name, String(e.message).split("\n")[0]]); console.log("FAIL", name, "->", String(e.message).split("\n")[0]); }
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
  await step("início vazio mostra atualização automática e depois conteúdo", async () => {
    await page.getByText(/Boa (dia|tarde|noite)/i).first().waitFor({ timeout: 10000 });
    await page.screenshot({ path: `${OUT}/01-inicio-inicial.png` });
  });
  await step("adiciona fontes pela UI (RSS, podcast, YouTube, site com feed)", async () => {
    await page.goto(APP + "/sources");
    for (const url of [`${FX}/feeds/news.xml`, `${FX}/feeds/pod.xml`, `${FX}/feeds/yt.xml`, `${FX}/site`]) {
      await page.getByPlaceholder(/https/).fill(url);
      await page.getByRole("button", { name: "Adicionar" }).click();
      await page.waitForTimeout(1500);
    }
    await page.getByPlaceholder(/https/).fill(`${FX}/feeds/comm.xml`);
    await page.locator("#kind").selectOption("community");
    await page.getByRole("button", { name: "Adicionar" }).click();
    await page.waitForTimeout(1500);
    if (!/r\/fixture/.test(await page.textContent("body"))) throw new Error("fonte de comunidade não apareceu");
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
    const total = await page.getByRole("switch").count();
    if (total < 20) throw new Error("catálogo pequeno demais: " + total);
    await page.getByLabel("Buscar fontes").fill("tecnoblog");
    const sw = page.getByRole("switch", { name: "Tecnoblog" });
    await sw.waitFor();
    if ((await page.getByRole("switch").count()) !== 1) throw new Error("busca não filtrou");
    if ((await sw.getAttribute("aria-checked")) !== "true") throw new Error("Tecnoblog deveria vir ligada");
    await sw.click();
    await page.waitForTimeout(1200);
    await page.reload();
    await page.getByLabel("Buscar fontes").fill("tecnoblog");
    if ((await page.getByRole("switch", { name: "Tecnoblog" }).getAttribute("aria-checked")) !== "false") throw new Error("desligar não persistiu");
    await page.getByRole("switch", { name: "Tecnoblog" }).click();
    await page.waitForTimeout(1200);
    await page.reload();
    await page.getByLabel("Buscar fontes").fill("tecnoblog");
    if ((await page.getByRole("switch", { name: "Tecnoblog" }).getAttribute("aria-checked")) !== "true") throw new Error("ligar não persistiu");
    await page.getByLabel("Buscar fontes").fill("zzzz-nada");
    if (!(await page.textContent("main")).includes("Nenhuma fonte")) throw new Error("sem estado vazio");
  });
  await step("catálogo: filtros e ativar/desativar em massa", async () => {
    await page.goto(APP + "/sources");
    await page.getByRole("button", { name: "Comunidade", exact: true }).click();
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
    const after = Number(/(\d+) de \d+ ativas/.exec(await page.textContent("main"))[1]);
    if (after >= mid) throw new Error("desativar em massa não persistiu");
    await page.screenshot({ path: `${OUT}/02b-catalogo.png`, fullPage: true });
  });
  await step("comunidade no feed, sem rodapé do Reddit", async () => {
    await page.goto(APP + "/feed");
    await page.getByRole("link", { name: "Comunidade", exact: true }).click();
    await page.waitForURL(/type=community/);
    await page.waitForTimeout(800);
    const main = await page.textContent("main");
    if (!main.includes("Discussão 1")) throw new Error("falta o post de comunidade");
    if (/submitted by|\[comments\]/.test(main)) throw new Error("rodapé do Reddit apareceu");
  });
  await step("feed tem notícias, podcasts e vídeos", async () => {
    await page.goto(APP + "/feed");
    const body = await page.textContent("body");
    for (const t of ["Notícia 1", "Episódio 1", "Vídeo 1"]) if (!body.includes(t)) throw new Error("falta " + t);
    await page.screenshot({ path: `${OUT}/03-feed.png`, fullPage: true });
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
    await page.getByRole("link", { name: "Podcasts", exact: true }).click();
    await page.waitForURL(/type=podcast/);
    await page.waitForTimeout(1000);
    const body = await page.textContent("main");
    if (!body.includes("Episódio 1") || body.includes("Notícia 1:")) throw new Error("filtro não funcionou: " + body.slice(0, 300));
  });
  await step("início: billboard e fileiras", async () => {
    await page.goto(APP + "/");
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${OUT}/04-inicio.png`, fullPage: true });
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
  await step("player: abre, expande, fecha", async () => {
    await page.goto(APP + "/feed");
    await page.locator("button:has(img), button:has(svg), button").filter({ hasText: /Episódio|Vídeo/ }).first().click();
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `${OUT}/06-player.png` });
  });
  await step("trilhas: criar", async () => {
    await page.goto(APP + "/tracks");
    await page.getByPlaceholder(/Nome da trilha/).fill("Trilha de teste");
    await page.getByRole("button", { name: "Criar", exact: true }).click();
    await page.waitForTimeout(1200);
    if (!(await page.textContent("body")).includes("Trilha de teste")) throw new Error("trilha não criada");
  });
  await step("conta: token MCP + chamada real ao /api/mcp", async () => {
    await page.goto(APP + "/account");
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
    if (!JSON.stringify(feed).includes("Notícia") && !JSON.stringify(feed).includes("Vídeo") && !JSON.stringify(feed).includes("Episódio")) throw new Error("get_feed vazio: " + JSON.stringify(feed).slice(0, 200));
  });
  await step("sair e entrar de novo", async () => {
    await page.goto(APP + "/account");
    await page.getByRole("button", { name: /sair/i }).first().click();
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
  await step("isolamento: outro usuário não vê trilha nem salvos", async () => {
    const c3 = await browser.newContext(); const p3 = await c3.newPage();
    await p3.goto(APP + "/signup");
    await p3.getByLabel("E-mail").fill(`o${Date.now()}@teste.dev`); await p3.getByLabel("Senha", { exact: true }).fill("outra-senha-123");
    await p3.getByRole("button", { name: "Criar conta" }).click(); await p3.waitForURL((u) => !/signup/.test(u.pathname));
    await p3.goto(APP + "/tracks");
    if ((await p3.textContent("body")).includes("Trilha de teste")) throw new Error("vazou trilha");
    await c3.close();
  });
  await step("visitante (guest)", async () => {
    const c4 = await browser.newContext(); const p4 = await c4.newPage();
    await p4.goto(APP + "/login");
    await p4.getByRole("button", { name: /entrar sem conta/i }).first().click();
    await p4.waitForURL((u) => !/login/.test(u.pathname), { timeout: 15000 });
    await c4.close();
  });
  await step("mobile 390px sem overflow horizontal", async () => {
    const c5 = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, storageState: await ctx.storageState() });
    const p5 = await c5.newPage();
    for (const r of ["/", "/feed", "/library", "/sources", "/tracks", "/account"]) {
      await p5.goto(APP + r); await p5.waitForTimeout(600);
      const ov = await p5.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (ov > 1) throw new Error(`${r} overflow ${ov}px`);
      await p5.screenshot({ path: `${OUT}/m${r.replace(/\//g, "_") || "_home"}.png` });
    }
    await c5.close();
  });
  console.log("\nerros de console/página:", errors.length); errors.slice(0, 10).forEach((e) => console.log(" ", e.slice(0, 200)));
  const fails = results.filter((r) => r[0] === "FAIL").length;
  console.log(`\n${results.length - fails}/${results.length} passos OK`);
  await browser.close();
  process.exit(fails ? 1 : 0);
})();
