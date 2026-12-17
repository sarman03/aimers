import Image from "next/image";
import Link from "next/link";
import { cn } from "@/lib/utils";

type LogoProps = { variant?: "dark" | "light"; size?: "md" | "lg"; className?: string };

/**
 * The Aimers logo. `dark` (navy lettering) is for white backgrounds; `light` (white lettering, the original artwork)
 * is for navy backgrounds. Files: public/brand/logo.png and logo-light.png, 341×240.
 */
export function Logo({ variant = "dark", size = "md", className }: LogoProps) {
  const src = variant === "light" ? "/brand/logo-light.png" : "/brand/logo.png";
  return (
    <Link href="/" aria-label="Aimers by Armaan Sood: home" className={cn("inline-flex shrink-0", className)}>
      <Image
        src={src}
        alt="Aimers by Armaan Sood"
        width={341}
        height={240}
        priority
        className={size === "lg" ? "h-24 w-auto" : "h-[52px] w-auto lg:h-[60px]"}
      />
    </Link>
  );
}
