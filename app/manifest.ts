import type { MetadataRoute } from "next";
import { SITE_NAME } from "@/lib/seo";

/** Lets phones add the site to the home screen with the Aimers icon and colours. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: SITE_NAME,
    short_name: "Aimers",
    description: "Online coaching for PAU CET, PPMET, university entrance and agriculture competitive examinations.",
    start_url: "/",
    display: "standalone",
    background_color: "#FFFFFF",
    theme_color: "#0B1F3A",
    icons: [
      { src: "/brand/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/brand/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
