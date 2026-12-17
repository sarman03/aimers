"use client";

import { LazyMotion, MotionConfig, domAnimation, m, type Variants } from "motion/react";
import type { ReactNode } from "react";

/**
 * Motion is loaded once, lazily, with the small `domAnimation` feature set (opacity/transform,
 * gestures, in-view). `reducedMotion="user"` turns transform animations off for people who
 * ask their OS for reduced motion. Content is always in the server HTML; motion only animates
 * opacity and transform.
 */
export function MotionProvider({ children }: { children: ReactNode }) {
  return (
    <LazyMotion features={domAnimation} strict>
      <MotionConfig reducedMotion="user">{children}</MotionConfig>
    </LazyMotion>
  );
}

const EASE_OUT = [0.22, 1, 0.36, 1] as const;
const VIEWPORT = { once: true, amount: 0.15, margin: "0px 0px -8% 0px" } as const;

// Lets a reveal keep the right HTML element (a list stays a list).
const TAGS = { div: m.div, section: m.section, ul: m.ul, ol: m.ol, li: m.li } as const;
type Tag = keyof typeof TAGS;
const ELEMENTS = TAGS as unknown as Record<Tag, typeof m.div>;

export type RevealFrom = "up" | "left" | "right" | "scale";
const START: Record<RevealFrom, { opacity: number; x?: number; y?: number; scale?: number }> = {
  up: { opacity: 0, y: 28 },
  left: { opacity: 0, x: -40 },
  right: { opacity: 0, x: 40 },
  scale: { opacity: 0, y: 16, scale: 0.96 },
};

type RevealProps = { children: ReactNode; className?: string; delay?: number; from?: RevealFrom; as?: Tag; id?: string };

/** Fades its children into place (rising, sliding in from a side, or growing) the first time they scroll into view. */
export function Reveal({ children, className, delay = 0, from = "up", as = "div", id }: RevealProps) {
  const Tag = ELEMENTS[as];
  return (
    <Tag
      id={id}
      className={className}
      initial={START[from]}
      whileInView={{ opacity: 1, x: 0, y: 0, scale: 1 }}
      viewport={VIEWPORT}
      transition={{ duration: 0.6, ease: EASE_OUT, delay }}
    >
      {children}
    </Tag>
  );
}

const item: Variants = {
  hidden: { opacity: 0, y: 28 },
  show: { opacity: 1, y: 0, transition: { duration: 0.55, ease: EASE_OUT } },
};

type StaggerProps = { children: ReactNode; className?: string; as?: Tag; delay?: number; step?: number };

/** A grid or list whose StaggerItem children reveal one after another as it scrolls into view. */
export function Stagger({ children, className, as = "div", delay = 0, step = 0.08 }: StaggerProps) {
  const Tag = ELEMENTS[as];
  const container: Variants = { hidden: {}, show: { transition: { staggerChildren: step, delayChildren: delay } } };
  return (
    <Tag className={className} variants={container} initial="hidden" whileInView="show" viewport={VIEWPORT}>
      {children}
    </Tag>
  );
}

export function StaggerItem({ children, className, as = "div" }: { children: ReactNode; className?: string; as?: Tag }) {
  const Tag = ELEMENTS[as];
  return (
    <Tag className={className} variants={item}>
      {children}
    </Tag>
  );
}
