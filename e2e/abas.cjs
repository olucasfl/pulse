// Mede quanto tempo leva do clique até a aba/filtro ficar ativa e o painel novo aparecer.
// Uso: APP=http://localhost:3300 FX_PORT=4030 node e2e/abas.cjs   (MAX_MS=150 faz falhar se passar disso)
const { chromium, devices } = require("playwright");
const { start } = require("./fixtures.cjs");
const APP = process.env.APP || "http://localhost:3300";
const MAX = Number(process.env.MAX_MS || 0);
const DEVICE = process.env.DEVICE;

(async () => {
  const fx = await start(Number(process.env.FX_PORT || 4030));
  const FX = fx.base;
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ serviceWorkers: "block", ...(DEVICE ? devices[DEVICE] : { viewport: { width: 1280, height: 860 } }) });
  ctx.setDefaultTimeout(15000);
  const page = await ctx.newPage();
  const rows = [];
  // Simula a latência do servidor em produção (Supabase + Vercel): atrasa pedidos de navegação/RSC.
  const LAT = Number(process.env.LATENCY_MS || 0);
  let reqs = 0;
  await page.route(/_rsc=|\/(account|feed|noticias|assistir|comunidade)(\?|$)/, async (route) => {
    const r = route.request();
    if (process.env.DBG) console.log("route", r.resourceType(), r.url());
    if (r.resourceType() === "fetch" || r.resourceType() === "document") { reqs++; if (LAT) await new Promise((x) => setTimeout(x, LAT)); }
    await route.continue();
  });

  await page.goto(APP + "/signup");
  await page.getByLabel("E-mail").fill(`a${Date.now()}@teste.dev`);
  await page.getByLabel("Senha", { exact: true }).fill("senha-forte-123");
  await page.getByRole("button", { name: "Criar conta" }).click();
  await page.waitForURL(/\/welcome/, { timeout: 20000 });
  await page.getByRole("button", { name: "Pular e usar o padrão" }).click();
  await page.waitForURL((u) => u.pathname === "/", { timeout: 90000 });

  await page.goto(APP + "/sources");
  await page.getByRole("tab", { name: /^Adicionar/ }).click();
  for (const url of [`${FX}/feeds/news.xml`, `${FX}/feeds/pod.xml`, `${FX}/feeds/yt.xml`]) {
    await page.getByPlaceholder(/Link, @canal/).fill(url);
    await page.getByRole("button", { name: "Adicionar" }).click();
    await page.waitForTimeout(1500);
  }
  await page.getByPlaceholder(/Link, @canal/).fill(`${FX}/feeds/comm.xml`);
  await page.evaluate(() => document.querySelectorAll("details").forEach((d) => (d.open = true)));
  await page.locator("#kind").selectOption("community");
  await page.getByRole("button", { name: "Adicionar" }).click();
  await page.waitForTimeout(1500);

  // Clica no controle e espera ele ficar marcado como ativo; devolve os ms. `expect` (opcional) é um texto que precisa estar visível.
  async function measure(screen, path, label, { scope = "", expect = "" } = {}) {
    await page.goto(APP + path);
    await page.waitForLoadState("networkidle").catch(() => {});
    await page.waitForTimeout(600);
    reqs = 0;
    let ms;
    try { ms = await page.evaluate(async ({ label, scope, expect }) => {
      const root = scope ? document.querySelector(scope) ?? document : document;
      const norm = (s) => s.replace(/\s+/g, " ").trim();
      const find = () => [...root.querySelectorAll("a, button, [role=tab], [role=radio]")].find((e) => {
        const t = norm(e.textContent || "");
        return t === label || t.startsWith(label + " ") || t.replace(/\d+$/, "").trim() === label;
      });
      const el = find();
      if (!el) return -1;
      const active = (e) => e.getAttribute("aria-current") === "page" || e.getAttribute("aria-current") === "true" || e.getAttribute("aria-selected") === "true" || e.getAttribute("aria-pressed") === "true";
      if (active(el)) return -2; // já estava ativo
      const t0 = performance.now();
      el.click();
      return await new Promise((resolve) => {
        const check = () => {
          const now = find();
          const ok = now && active(now) && (!expect || document.body.innerText.includes(expect));
          if (ok) return resolve(Math.round(performance.now() - t0));
          if (performance.now() - t0 > 8000) return resolve(8000);
          requestAnimationFrame(check);
        };
        check();
      });
    }, { label, scope, expect }); } catch { ms = 9999; }
    await page.waitForTimeout(300);
    rows.push([screen, label, ms, reqs]);
    console.log(`${String(ms).padStart(5)} ms  ${reqs} req  ${screen} › ${label}${ms === -1 ? "  (controle não encontrado)" : ms === -2 ? "  (já ativo)" : ""}`);
  }

  // Tema: cria um assunto para ter chip, depois mede o clique no chip em cada tela.
  await page.goto(APP + "/account");
  for (const t of ["episodio", "noticia", "discussao"]) {
    await page.locator("#topic").fill(t);
    await page.getByRole("button", { name: "Salvar", exact: true }).click();
    await page.waitForTimeout(1200);
  }
  await measure("Conta", "/account", "O que o Pulse aprendeu", { expect: "Além do que você escolheu" });
  await measure("Conta", "/account", "Conectar", { expect: "Conectar" });
  await measure("Todos (/feed)", "/feed", "Vídeos");
  await measure("Todos (/feed)", "/feed", "Podcasts");
  await measure("Todos (/feed)", "/feed", "Português");
  await measure("Notícias", "/noticias", "Português");
  await measure("Notícias", "/noticias", "Inglês");
  await measure("Assistir", "/assistir", "Podcasts");
  await measure("Assistir", "/assistir", "Português");
  await measure("Comunidade", "/comunidade", "Inglês");
  await measure("Comunidade", "/comunidade", "Mais recentes");
  await measure("Comunidade", "/comunidade", "Todos");
  await measure("Tema em Tudo", "/feed", "Episodio");
  await measure("Tema em Assistir", "/assistir", "Episodio");
  await measure("Tema em Notícias", "/noticias", "Noticia");
  await measure("Tema em Comunidade", "/comunidade", "Discussao");
  await measure("Fontes", "/sources", "Catálogo");
  await measure("Fontes", "/sources", "Adicionar");
  await measure("Biblioteca", "/library", "Salvos");
  await measure("Biblioteca", "/library", "Histórico");

  console.log("\n| Tela | Controle | ms | pedidos ao servidor |\n|---|---|---|---|");
  for (const [s, l, ms, q] of rows) console.log(`| ${s} | ${l} | ${ms} | ${q} |`);
  const bad = rows.filter(([, , ms]) => ms >= 0 && MAX && ms > MAX);
  const missing = rows.filter(([, , ms]) => ms === -1);
  await browser.close(); fx.server.close();
  if (missing.length) { console.error("controles não encontrados:", missing.map((r) => r[1]).join(", ")); process.exit(1); }
  if (bad.length) { console.error(`acima de ${MAX} ms:`, bad.map((r) => `${r[0]} › ${r[1]} (${r[2]})`).join("; ")); process.exit(1); }
})().catch((e) => { console.error(e); process.exit(1); });
