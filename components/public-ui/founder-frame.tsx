import Image from "next/image";
import { cn } from "@/lib/utils";
import type { FacultySummary } from "@/lib/content/types";

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join("");
}

/**
 * A tall portrait frame for the founder. Uses the faculty photo uploaded in the admin panel; until there is one it
 * shows a navy and gold monogram, never a stock photo.
 */
export function FounderFrame({ person, className, sizes = "(min-width: 1024px) 28rem, 90vw", captionClassName }: { person: FacultySummary | null; className?: string; sizes?: string; captionClassName?: string }) {
  const name = person?.name ?? "Armaan Sood";
  return (
    <figure className={cn("relative overflow-hidden rounded-[28px] bg-gradient-to-b from-steel to-night ring-1 ring-inset ring-white/10", className)}>
      {person?.photo ? (
        <Image src={person.photo} alt={name} fill sizes={sizes} className="object-cover" priority />
      ) : (
        <div aria-hidden className="absolute inset-0 flex items-center justify-center">
          <span className="absolute aspect-square w-[78%] rounded-full border border-gold-300/20" />
          <span className="absolute aspect-square w-[54%] rounded-full border border-gold-300/35" />
          <span className="gold-fill bg-clip-text font-display text-[clamp(4rem,12vw,7.5rem)] font-extrabold leading-none text-transparent">{initials(name)}</span>
        </div>
      )}
      <figcaption className={cn("absolute inset-x-0 bottom-0 bg-gradient-to-t from-night/95 via-night/60 to-transparent px-5 pb-5 pt-16", captionClassName)}>
        <span className="block font-display text-xl font-bold text-white">{name}</span>
        {person?.title && <span className="block text-sm text-navy-100/80">{person.title}</span>}
      </figcaption>
    </figure>
  );
}
