// Sobe o servidor de fixtures (feeds de mentira), roda o teste de usuário e encerra o servidor.
const { start } = require("./fixtures.cjs");
(async () => {
  const fx = await start(Number(process.env.FX_PORT || 4010));
  process.env.FX = fx.base;
  try { require("./user.cjs"); } catch (e) { console.error(e); process.exit(1); }
  process.on("exit", () => fx.server.close());
})();
