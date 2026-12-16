import { Header } from "@/components/brand/header";
import { Footer } from "@/components/brand/footer";
import { WhatsAppButton } from "@/components/brand/whatsapp-button";
import { MotionProvider } from "@/components/motion/motion";
import { listExamCategories } from "@/lib/content/catalog";
import { getSiteContent } from "@/lib/content/site-content";
import { normalizeIndianNumber } from "@/lib/whatsapp";

export default async function PublicLayout({ children }: LayoutProps<"/">) {
  const [categories, contact, social, whatsapp] = await Promise.all([
    listExamCategories(),
    getSiteContent("contact"),
    getSiteContent("social"),
    getSiteContent("whatsapp"),
  ]);

  return (
    <MotionProvider>
      <Header />
      <main id="main">{children}</main>
      <Footer categories={categories} contact={contact} social={social} />
      {normalizeIndianNumber(whatsapp.number) && <WhatsAppButton number={whatsapp.number} messages={whatsapp.messages} />}
    </MotionProvider>
  );
}
