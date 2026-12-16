import Image from "next/image";
import { cn } from "@/lib/utils";

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
}

export function Avatar({ name, photo, size = 96, className }: { name: string; photo?: string | null; size?: number; className?: string }) {
  if (photo) {
    return (
      <Image src={photo} alt={name} width={size} height={size} className={cn("rounded-full object-cover", className)} style={{ width: size, height: size }} />
    );
  }
  return (
    <div
      aria-hidden
      className={cn("flex items-center justify-center rounded-full bg-navy-900 font-display font-bold text-gold-300", className)}
      style={{ width: size, height: size, fontSize: size / 2.8 }}
    >
      {initials(name)}
    </div>
  );
}
