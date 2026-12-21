// Auditoria de acessibilidade (axe-core) nas telas principais, em tema claro e escuro.
const { chromium } = require("playwright");
const fs = require("node:fs");
const AXE = process.env.AXE || require.resolve("axe-core/axe.min.js");
const APP = process.env.APP || "http://localhost:3100";
(async () => {
  const src = fs.readFileSync(AXE, "utf8");
  const browser = await chromium.launch();
  let total = 0;
  for (const scheme of ["light", "dark"]) {
    const ctx = await browser.newContext({ colorScheme: scheme, viewport: { width: 1280, height: 860 } });
    const page = await ctx.newPage();
    await page.goto(APP + "/login");
    await page.addScriptTag({ content: src });
    const pub = [["/login", await page.evaluate(() => axe.run())]];
    await page.goto(APP + "/signup");
    await page.getByRole("button", { name: "Entrar sem conta" }).click();
    await page.waitForURL((u) => !/signup/.test(u.pathname));
    const pages = [...pub];
    for (const r of ["/", "/feed", "/noticias", "/assistir", "/comunidade", "/library", "/sources", "/tracks", "/account"]) {
      await page.goto(APP + r); await page.waitForTimeout(700);
      await page.addScriptTag({ content: src });
      pages.push([r, await page.evaluate(() => axe.run())]);
    }
    for (const [r, res] of pages) for (const v of res.violations) {
      total++;
      console.log(`[${scheme}] ${r} ${v.impact} ${v.id}: ${v.help} (${v.nodes.length}) ${v.nodes[0].target.join(" ")}`);
    }
    await ctx.close();
  }
  console.log("violações:", total);
  await browser.close();
})();
