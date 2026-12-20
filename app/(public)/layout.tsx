import { AnnouncementBar } from "@/components/brand/announcement-bar";
import { OfferRibbon } from "@/components/brand/offer-ribbon";
import { Header } from "@/components/brand/header";
import { HeaderAccount, MobileHeaderAccount } from "@/components/brand/header-account";
import { Footer } from "@/components/brand/footer";
import { WhatsAppButton } from "@/components/brand/whatsapp-button";
import { MotionProvider } from "@/components/motion/motion";
import { Suspense } from "react";
import { getPublicAnnouncement } from "@/lib/content/announcements";
import { listExamCategories } from "@/lib/content/catalog";
import { listTestimonials } from "@/lib/content/people";
import { getSiteContent } from "@/lib/content/site-content";
import { normalizeIndianNumber } from "@/lib/whatsapp";

export default async function PublicLayout({ children }: LayoutProps<"/">) {
  const [categories, contact, social, whatsapp, announcement, reviews] = await Promise.all([
    listExamCategories(),
    getSiteContent("contact"),
    getSiteContent("social"),
    getSiteContent("whatsapp"),
    getPublicAnnouncement(),
    listTestimonials({ limit: 1 }),
  ]);

  return (
    <MotionProvider>
      <div className="theme-public">
      <OfferRibbon />
      {announcement && <AnnouncementBar announcement={announcement} />}
      <Header
        account={<Suspense><HeaderAccount /></Suspense>}
        mobileAccount={<Suspense><MobileHeaderAccount /></Suspense>}
      />
      {/* overflow-x: clip (not hidden) so content sliding in from a side never makes the page scroll sideways, and sticky still works */}
      <main id="main" className="overflow-x-clip">{children}</main>
      <Footer categories={categories} contact={contact} social={social} hasReviews={reviews.length > 0} />
      {normalizeIndianNumber(whatsapp.number) && <WhatsAppButton number={whatsapp.number} messages={whatsapp.messages} />}
      </div>
    </MotionProvider>
  );
}
