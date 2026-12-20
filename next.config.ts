import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Banco embutido do modo local (WASM): não deve ser empacotado.
  serverExternalPackages: ["@electric-sql/pglite"],
  /* config options here */
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
