import Link from "next/link";
import { ArrowRight } from "lucide-react";

const COPIES = 8; // must stay even: the animation moves the track by half its width, which then looks identical

/**
 * The one-enrolment offer, scrolling right to left above the header. One link to the courses page; the repeated copies
 * are hidden from screen readers. Pauses on hover and focus, and stands still with reduced motion (globals.css).
 */
export function OfferRibbon() {
  return (
    <Link href="/courses" className="marquee gold-fill block overflow-hidden text-night focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-night">
      <span className="marquee-track flex w-max motion-reduce:w-full" style={{ ["--marquee-duration" as string]: "60s" }}>
        {Array.from({ length: COPIES }, (_, i) => (
          <span key={i} aria-hidden={i > 0 || undefined} className="shrink-0 whitespace-nowrap px-8 py-2 text-sm leading-6 motion-reduce:shrink motion-reduce:whitespace-normal motion-reduce:text-center">
            <strong className="font-bold">One Enrolment, Complete Access:</strong>{" "}
            <span className="font-medium">Enrol in any one course and unlock all current Aimers courses at no extra cost.</span>{" "}
            <span className="ml-1 whitespace-nowrap font-bold underline underline-offset-2">View courses<ArrowRight aria-hidden className="ml-1 inline h-3.5 w-3.5 -translate-y-px" /></span>
          </span>
        ))}
      </span>
    </Link>
  );
}
