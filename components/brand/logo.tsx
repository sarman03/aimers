import Image from "next/image";
import Link from "next/link";
import { cn } from "@/lib/utils";

type LogoProps = { variant?: "dark" | "light"; className?: string };

/** Logo slot. Replace /public/brand/logo.svg and logo-light.svg with the client's files. */
export function Logo({ variant = "dark", className }: LogoProps) {
  const src = variant === "light" ? "/brand/logo-light.svg" : "/brand/logo.svg";
  return (
    <Link href="/" aria-label="Aimers by Armaan Sood — home" className={cn("inline-flex shrink-0", className)}>
      <Image src={src} alt="Aimers by Armaan Sood" width={176} height={38} priority />
    </Link>
  );
}
