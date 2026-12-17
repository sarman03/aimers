import { buildMetadata } from "@/lib/seo";

export const metadata = buildMetadata({ title: "Test in progress", path: "/exam", noIndex: true });

// A distraction-free screen: no site header, footer or dashboard menu while a test is running.
export default function ExamLayout({ children }: LayoutProps<"/exam">) {
  return children;
}
