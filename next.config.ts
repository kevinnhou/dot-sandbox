import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Nothing writes into the repository while the site runs: `next dev` would
  // otherwise add and keep up to date an `AGENTS.md` (ROADMAP.md, friction log).
  agentRules: false,
  // Pages come from history at build time and never from the request, so each
  // is prerendered and an unknown address is a 404 (ARCHITECTURE.md §14.1).
  cacheComponents: false,
  experimental: { agentUpgrade: false },
  partialPrefetching: false,
  reactCompiler: true,
  turbopack: {
    rules: {
      "*.css": {
        as: "*.css",
        loaders: ["@tailwindcss/turbopack"],
      },
    },
  },
};

export default nextConfig;
