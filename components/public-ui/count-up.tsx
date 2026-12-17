"use client";

import { animate, useInView, useReducedMotion } from "motion/react";
import { useEffect, useRef } from "react";

/**
 * A number that counts up from zero the first time it scrolls into view. The real value is in the server HTML, so it
 * reads correctly without JavaScript and for screen readers; with reduced motion it never animates.
 */
export function CountUp({ value, className }: { value: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.6 });
  const reduce = useReducedMotion();
  useEffect(() => {
    const el = ref.current;
    if (!el || !inView || reduce || value <= 0) return;
    const controls = animate(0, value, {
      duration: Math.min(1.6, 0.6 + value / 40),
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (v) => {
        el.textContent = Math.round(v).toLocaleString("en-IN");
      },
    });
    return () => controls.stop();
  }, [inView, reduce, value]);
  return <span ref={ref} className={className}>{value.toLocaleString("en-IN")}</span>;
}
