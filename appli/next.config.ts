import path from "node:path";
import type { NextConfig } from "next";

// AluMg Devis : devis 100 % locaux (sans réseau), fil et messagerie en ligne. Export statique emballé par Capacitor (dossier android/).
// Elle réutilise lib/ et components/ du site : la racine de Turbopack est le dépôt entier.
const nextConfig: NextConfig = {
  output: "export",
  distDir: process.env.NEXT_DIST_DIR ?? ".next",
  poweredByHeader: false,
  images: { unoptimized: true },
  // développement dans un navigateur seulement : /api/* renvoyé au site lancé en local (ALUMG_DEV_API=http://localhost:3000), sans CORS
  ...(process.env.ALUMG_DEV_API && process.env.NODE_ENV !== "production" ? { rewrites: async () => [{ source: "/api/:path*", destination: `${process.env.ALUMG_DEV_API}/api/:path*` }] } : {}),
  turbopack: {
    root: path.join(__dirname, ".."),
    rules: { "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" } },
  },
};

export default nextConfig;
