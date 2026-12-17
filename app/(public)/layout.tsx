import { AnnouncementBar } from "@/components/brand/announcement-bar";
import { Header } from "@/components/brand/header";
import { Footer } from "@/components/brand/footer";
import { WhatsAppButton } from "@/components/brand/whatsapp-button";
import { MotionProvider } from "@/components/motion/motion";
import { getPublicAnnouncement } from "@/lib/content/announcements";
import { listExamCategories } from "@/lib/content/catalog";
import { getSiteContent } from "@/lib/content/site-content";
import { normalizeIndianNumber } from "@/lib/whatsapp";

export default async function PublicLayout({ children }: LayoutProps<"/">) {
  const [categories, contact, social, whatsapp, announcement] = await Promise.all([
    listExamCategories(),
    getSiteContent("contact"),
    getSiteContent("social"),
    getSiteContent("whatsapp"),
    getPublicAnnouncement(),
  ]);

  return (
    <MotionProvider>
      <div className="theme-public">
      {announcement && <AnnouncementBar announcement={announcement} />}
      <Header />
      <main id="main">{children}</main>
      <Footer categories={categories} contact={contact} social={social} />
      {normalizeIndianNumber(whatsapp.number) && <WhatsAppButton number={whatsapp.number} messages={whatsapp.messages} />}
      </div>
    </MotionProvider>
  );
}
