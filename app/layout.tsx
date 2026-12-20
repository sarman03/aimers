import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Instrument_Sans, Inter, Plus_Jakarta_Sans } from "next/font/google";
import { Suspense } from "react";
import { ConfirmHost } from "@/components/ui/confirm-dialog";
import { EarlySubmitScript } from "@/components/ui/early-submit";
import { FlashToasts, Toaster } from "@/components/ui/toast";
import { NavigationFeedback } from "@/components/ui/navigation-feedback";
import { OG_IMAGE, SITE_NAME } from "@/lib/seo";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-jakarta",
  weight: ["500", "600", "700", "800"],
  display: "swap",
});
// The public site's typefaces (applied by .theme-public in the public layout; dashboards keep Inter and Jakarta).
const bricolage = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font-bricolage", weight: ["500", "600", "700", "800"], display: "swap" });
const instrument = Instrument_Sans({ subsets: ["latin"], variable: "--font-instrument", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
  title: { default: `${SITE_NAME} — Online Coaching for PAU CET, BSET, PPMET & Nursing`, template: `%s | ${SITE_NAME}` },
  description: "Live online classes, study material and an integrated online test series for PAU CET, BSET, PPMET and nursing entrance examinations.",
  applicationName: SITE_NAME,
  appleWebApp: { title: "Aimers", capable: true, statusBarStyle: "default" },
  openGraph: { siteName: SITE_NAME, locale: "en_IN", type: "website", images: [OG_IMAGE] },
  twitter: { card: "summary_large_image", images: [OG_IMAGE.url] },
};

export const viewport: Viewport = { themeColor: "#0B1F3A" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} ${jakarta.variable} ${bricolage.variable} ${instrument.variable}`}>
      <body>
        <EarlySubmitScript />
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-md focus:bg-gold-500 focus:px-4 focus:py-2 focus:text-navy-950"
        >
          Skip to content
        </a>
        <Suspense>
          <NavigationFeedback />
        </Suspense>
        {children}
        <Suspense>
          <FlashToasts />
        </Suspense>
        <Toaster />
        <ConfirmHost />
      </body>
    </html>
  );
}
