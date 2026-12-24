import Link from "next/link";
import { ArrowRight } from "lucide-react";

/** The one-enrolment offer above the header, as still text that wraps so all of it can be read on a phone. One link to the courses page. */
export function OfferRibbon() {
  return (
    <Link href="/courses" className="gold-fill block px-4 py-2 text-center text-[13px] leading-5 text-night focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-night sm:text-sm sm:leading-6">
      <strong className="font-bold">One Enrolment, Complete Access:</strong>{" "}
      <span className="font-medium">Enrol in any one course and unlock all current Aimers courses at no extra cost.</span>{" "}
      <span className="ml-1 whitespace-nowrap font-bold underline underline-offset-2">View courses<ArrowRight aria-hidden className="ml-1 inline h-3.5 w-3.5 -translate-y-px" /></span>
    </Link>
  );
}
