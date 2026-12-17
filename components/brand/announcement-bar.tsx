import Link from "next/link";
import { ArrowRight, Megaphone } from "lucide-react";
import type { PublicAnnouncement } from "@/lib/content/announcements";

/** Slim notice above the header. The link sits inline in the sentence (exempt from the 44px target rule), keeping the bar one or two lines tall on phones. */
export function AnnouncementBar({ announcement }: { announcement: PublicAnnouncement }) {
  const external = /^https?:\/\//i.test(announcement.linkUrl);
  return (
    <div data-surface="dark" className="border-b border-white/10 bg-night text-white">
      <p className="mx-auto max-w-7xl px-4 py-2.5 text-center text-sm leading-6">
        <Megaphone className="mr-2 inline h-4 w-4 -translate-y-px text-gold-300" aria-hidden />
        <span className="font-medium">{announcement.title}</span>
        {announcement.linkUrl && (
          <>
            {" "}
            <Link
              href={announcement.linkUrl}
              {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
              className="ml-1 whitespace-nowrap font-semibold text-gold-300 underline underline-offset-2 hover:text-gold-100"
            >
              {announcement.linkLabel}
              <ArrowRight className="ml-1 inline h-3.5 w-3.5 -translate-y-px" aria-hidden />
            </Link>
          </>
        )}
      </p>
    </div>
  );
}
