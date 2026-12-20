/* eslint-disable @typescript-eslint/no-require-imports */
// Gera os ícones do app: `NODE_PATH=$(npm root -g) node scripts/make-icons.cjs` (precisa do Playwright).
const { chromium } = require("playwright");

// scale < 1 deixa o desenho dentro da zona segura dos ícones "maskable".
const svg = (size, { round, scale }) => `
<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 512 512">
  <defs>
    <radialGradient id="bg" cx="30%" cy="18%" r="95%">
      <stop offset="0" stop-color="#1B1F3A"/><stop offset=".55" stop-color="#0B0D18"/><stop offset="1" stop-color="#06070C"/>
    </radialGradient>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#A89CFF"/><stop offset="1" stop-color="#38D6F2"/></linearGradient>
    <linearGradient id="ring" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8B7CFF" stop-opacity=".9"/><stop offset="1" stop-color="#38D6F2" stop-opacity=".35"/></linearGradient>
    <radialGradient id="halo" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#6D5BFF" stop-opacity=".38"/><stop offset="1" stop-color="#6D5BFF" stop-opacity="0"/></radialGradient>
    <filter id="glow" x="-30%" y="-60%" width="160%" height="220%"><feGaussianBlur stdDeviation="9"/></filter>
  </defs>
  <rect width="512" height="512" rx="${round}" fill="url(#bg)"/>
  <g transform="translate(256 256) scale(${scale}) translate(-256 -256)">
    <circle cx="256" cy="256" r="230" fill="url(#halo)"/>
    <circle cx="256" cy="256" r="168" fill="none" stroke="url(#ring)" stroke-width="7"/>
    <path id="p" d="M104 262 H190 L222 190 L270 336 L308 232 L328 262 H408" fill="none" stroke="url(#g)" stroke-width="26" stroke-linecap="round" stroke-linejoin="round" filter="url(#glow)" opacity=".75"/>
    <path d="M104 262 H190 L222 190 L270 336 L308 232 L328 262 H408" fill="none" stroke="url(#g)" stroke-width="22" stroke-linecap="round" stroke-linejoin="round"/>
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
