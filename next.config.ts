import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Banco embutido do modo local (WASM): não deve ser empacotado.
  serverExternalPackages: ["@electric-sql/pglite"],
  async headers() {
    return [
      {
        // A tela de consentimento não pode ser embutida em iframe (clickjacking).
        source: "/oauth/authorize",
        headers: [
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
          { key: "X-Frame-Options", value: "DENY" },
        ],
      },
    ];
  },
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
