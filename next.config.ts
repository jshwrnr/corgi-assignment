import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Off on purpose: every page shows money computed from the ledger and must
  // always be read fresh at request time. See docs/DECISIONS.md.
  cacheComponents: false,
  devIndicators: { position: "bottom-right" },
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
