/* eslint-disable @typescript-eslint/no-require-imports */
// Gera os ícones do app: `NODE_PATH=$(npm root -g) node scripts/make-icons.cjs` (precisa do Playwright).
const { chromium } = require("playwright");

// scale < 1 deixa o desenho dentro da zona segura dos ícones "maskable".
const svg = (size, { round, scale }) => `
<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="${round}" fill="#17150F"/>
  <g transform="translate(256 256) scale(${scale}) translate(-256 -256)">
    <path d="M96 262 H190 L222 184 L270 340 L308 228 L330 262 H416" fill="none" stroke="#FF7358" stroke-width="30" stroke-linecap="square" stroke-linejoin="miter"/>
  </g>
</svg>`;

(async () => {
  const b = await chromium.launch();
  const shot = async (name, size, opts) => {
    const p = await b.newPage({ viewport: { width: size, height: size } });
    await p.setContent(`<body style="margin:0;background:transparent">${svg(size, opts)}</body>`);
    await p.screenshot({ path: "public/icons/" + name, omitBackground: true });
    await p.close();
  };
  await shot("icon-512.png", 512, { round: 112, scale: 1 });
  await shot("icon-192.png", 192, { round: 42, scale: 1 });
  await shot("maskable-512.png", 512, { round: 0, scale: 0.78 });
  await shot("apple-touch-icon.png", 180, { round: 0, scale: 0.92 });
  await b.close();
})();
