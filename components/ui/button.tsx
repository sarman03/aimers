import Link from "next/link";
import type { ButtonHTMLAttributes, ComponentProps } from "react";
import { cn } from "@/lib/utils";
import { FormSpinner } from "./form-spinner";

type Variant = "primary" | "secondary" | "outline" | "outline-light" | "ghost" | "cta" | "glass";
type Size = "sm" | "md" | "lg";

const variants: Record<Variant, string> = {
  primary: "gold-fill rounded-xl text-night shadow-[0_6px_16px_-8px_rgb(214_169_43/0.6),inset_0_1px_0_rgb(255_255_255/0.4)] hover:brightness-105",
  secondary: "rounded-xl bg-navy-900 text-white hover:bg-navy-800",
  outline: "rounded-xl border border-navy-200 bg-white text-navy-900 hover:border-navy-900 hover:bg-mist",
  "outline-light": "border border-white/40 text-white hover:bg-white/10",
  ghost: "text-navy-900 hover:bg-navy-50",
  // Public site: the gold call to action, and its quiet partner on dark surfaces.
  cta: "gold-fill rounded-xl text-night shadow-[0_8px_24px_-8px_rgb(214_169_43/0.6),inset_0_1px_0_rgb(255_255_255/0.45)] hover:brightness-105 hover:shadow-[0_12px_32px_-8px_rgb(214_169_43/0.7),inset_0_1px_0_rgb(255_255_255/0.45)]",
  glass: "rounded-xl bg-white/[0.07] text-white ring-1 ring-inset ring-white/20 backdrop-blur hover:bg-white/[0.12]",
};

const sizes: Record<Size, string> = {
  sm: "h-10 px-4 text-sm",
  md: "h-11 px-5 text-sm",
  lg: "h-12 px-6 text-base",
};

export function buttonClasses(opts: { variant?: Variant; size?: Size; className?: string } = {}): string {
  const { variant = "primary", size = "md", className } = opts;
  return cn(
    "busy-mark inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition duration-200 active:scale-[0.98]",
    "disabled:pointer-events-none disabled:opacity-60",
    variants[variant],
    sizes[size],
    className,
  );
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size };

/** Submit buttons show a spinner by themselves while their form is being sent. */
export function Button({ variant, size, className, children, ...props }: ButtonProps) {
  return (
    <button className={buttonClasses({ variant, size, className })} {...props}>
      {props.type === "submit" && <FormSpinner />}
      {children}
    </button>
  );
}

type ButtonLinkProps = ComponentProps<typeof Link> & { variant?: Variant; size?: Size };

export function ButtonLink({ variant, size, className, ...props }: ButtonLinkProps) {
  return <Link className={buttonClasses({ variant, size, className })} {...props} />;
}
