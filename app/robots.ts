import type { MetadataRoute } from "next";
import { getSiteUrl } from "@/lib/seo";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/student", "/teacher", "/admin", "/exam", "/api", "/login", "/register", "/forgot-password"] }],
    sitemap: `${getSiteUrl()}/sitemap.xml`,
  };
}
