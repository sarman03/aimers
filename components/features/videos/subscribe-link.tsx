import { ArrowUpRight } from "lucide-react";
import { buttonClasses } from "@/components/ui/button";
import { subscribeUrl } from "@/lib/content/videos";

/** Shown once the channel's address is saved under Website → Social links. */
export function SubscribeLink({ channel }: { channel: string }) {
  if (!channel) return null;
  return (
    <a href={subscribeUrl(channel)} target="_blank" rel="noopener noreferrer" className={buttonClasses({ variant: "outline" })}>
      Subscribe on YouTube <ArrowUpRight aria-hidden className="h-4 w-4" /><span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}
