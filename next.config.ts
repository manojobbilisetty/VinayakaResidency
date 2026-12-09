import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Every screen shows live, per-user data, so we keep the classic
  // "dynamic by default" model instead of Cache Components.
  // The bill image reads its fonts from disk; make sure Vercel ships them.
  outputFileTracingIncludes: { "/api/bill-image": ["./assets/fonts/**"] },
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
