import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    // A 4 MB image upload plus the form fields; stays under Netlify's 6 MB function request limit.
    serverActions: { bodySizeLimit: "5mb" },
  },
  async headers() {
    const security = [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      // No other site may frame Aimers pages (clickjacking). Razorpay's checkout opens its own frame on our page, which this doesn't affect.
      { key: "X-Frame-Options", value: "DENY" },
      { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), browsing-topics=()" },
      ...(process.env.NODE_ENV === "production" ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }] : []),
    ];
    return [{ source: "/:path*", headers: security }];
  },
  async redirects() {
    // Faculty now lives on the About page; profile pages stay at /faculty/[slug].
    return [
      { source: "/faculty", destination: "/about#faculty", permanent: true },
      // Faculty profiles and teacher logins are edited together under Teachers.
      { source: "/admin/faculty/:path*", destination: "/admin/teachers/:path*", permanent: false },
      // Every test now lives under Tests, whoever it is for.
      { source: "/:role(admin|teacher)/test-series/tests/:path*", destination: "/:role/tests/:path*", permanent: false },
      // Online checkout is off: students enrol through WhatsApp.
      { source: "/student/checkout/:slug", destination: "/student/enrol/:slug", permanent: false },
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
