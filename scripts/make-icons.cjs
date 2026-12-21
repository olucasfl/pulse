/* eslint-disable @typescript-eslint/no-require-imports */
// Gera os PNGs da marca e os ícones do app a partir dos SVG de public/brand.
// Uso: python3 scripts/make-brand.py && NODE_PATH=$(npm root -g) node scripts/make-icons.cjs && python3 scripts/make-favicon.py
const { chromium } = require("playwright");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const brand = (n) => fs.readFileSync(path.join(root, "public/brand", n), "utf8");
const LINE = "M18 10V54M18 10H32A14 14 0 0 1 32 38H18";
const INK = "#17150F", PAPER = "#F6F3EC", RED_DK = "#FF7358";

// Marca sobre fundo cheio (ícones "maskable" e do iOS: o sistema recorta o formato)
const full = (size, scale) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 64 64"><rect width="64" height="64" fill="${INK}"/><g transform="translate(32 32) scale(${scale}) translate(-32 -32)"><path d="${LINE}" fill="none" stroke="${PAPER}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/><circle cx="32" cy="24" r="5.5" fill="${RED_DK}"/></g></svg>`;

(async () => {
  const b = await chromium.launch();
  const render = async (svg, out, w, h, bg = true) => {
    const p = await b.newPage({ viewport: { width: w, height: h } });
    await p.setContent(`<body style="margin:0;background:transparent"><div style="width:${w}px;height:${h}px">${svg.replace(/<svg /, `<svg style="width:100%;height:100%" `)}</div></body>`);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    await p.screenshot({ path: out, omitBackground: bg });
    await p.close();
  };
  const icons = path.join(root, "public/icons");
  await render(brand("pulse-tile.svg"), `${icons}/icon-512.png`, 512, 512);
  await render(brand("pulse-tile.svg"), `${icons}/icon-192.png`, 192, 192);
  await render(full(512, 0.62), `${icons}/maskable-512.png`, 512, 512);
  await render(full(180, 0.78), `${icons}/apple-touch-icon.png`, 180, 180);
  for (const s of [16, 32, 48]) await render(fs.readFileSync(path.join(root, "src/app/icon.svg"), "utf8").replace(/<style>.*<\/style>/, "").replace('class="t"', `fill="${INK}"`).replace('class="l"', `stroke="${PAPER}"`).replace('class="d"', `fill="${RED_DK}"`), `${path.join(__dirname, "..", ".data")}/fav-${s}.png`, s, s);

  const png = path.join(root, "public/brand/png");
  for (const n of fs.readdirSync(path.join(root, "public/brand")).filter((f) => f.endsWith(".svg"))) {
    const svg = brand(n);
    const [, w, h] = /viewBox="0 0 (\d+) (\d+)"/.exec(svg);
    const k = n.startsWith("pulse-tile") || n.startsWith("pulse-mark") ? 1024 / w : 2400 / w;
    await render(svg, `${png}/${n.replace(".svg", ".png")}`, Math.round(w * k), Math.round(h * k));
  }

  // Imagem de compartilhamento (link colado em chat e redes)
  const logo = brand("pulse-logo-dark.svg").replace(/<svg /, '<svg style="height:110px;width:auto" ');
  const og = `<div style="width:1200px;height:630px;background:${INK};color:${PAPER};font-family:system-ui,sans-serif;display:flex;flex-direction:column;justify-content:center;gap:34px;padding:0 90px;box-sizing:border-box">${logo}<div style="font-size:64px;font-weight:700;letter-spacing:-.03em;line-height:1.05;max-width:900px">O pulso do seu dia.</div><div style="font-size:28px;color:#A9A394">Vídeos, podcasts, notícias e conversas escolhidos para a sua rotina.</div></div>`;
  const p = await b.newPage({ viewport: { width: 1200, height: 630 } });
  await p.setContent(`<body style="margin:0">${og}</body>`);
  await p.screenshot({ path: path.join(root, "public/brand/pulse-og.png") });
  await b.close();
})();
