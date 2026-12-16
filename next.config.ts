import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    // A 4 MB image upload plus the form fields; stays under Netlify's 6 MB function request limit.
    serverActions: { bodySizeLimit: "5mb" },
  },
  async redirects() {
    // Faculty now lives on the About page; profile pages stay at /faculty/[slug].
    return [{ source: "/faculty", destination: "/about#faculty", permanent: true }];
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
