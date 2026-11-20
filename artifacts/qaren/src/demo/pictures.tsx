/**
 * Pictures for the agent's rooms (Nasser, 20 Nov 2026, 17:57: «add images, or imaginary companies, when you suggest
 * better deals, just for show»).
 *
 * Two kinds, both drawn here and neither taken from anywhere:
 *  - a bill's picture: line work in the seal's gold on its plate, like the engraving on the rest of the site;
 *  - an imaginary company's mark. The sample prices are examples, so no real company is ever shown beside one
 *    (the fixture's own rule). The companies are made up, named «ألف» and «باء», and each is labelled «شركة خيالية».
 */
import type { ReactNode } from "react";

const GOLD = "var(--seal-gold, #E6C66E)";
const PLATE = "var(--seal-plate, #07261D)";

export type BillArtId = "mobile" | "streaming" | "groceries";

export function BillArt({ id }: { id: string }) {
  return (
    <span className="demo-art" aria-hidden>
      <svg viewBox="0 0 64 64" width="64" height="64" fill="none" stroke={GOLD} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        <rect x="0" y="0" width="64" height="64" fill={PLATE} stroke="none" />
        <circle cx="32" cy="32" r="27" strokeWidth="0.8" opacity="0.55" />
        <circle cx="32" cy="32" r="24.5" strokeWidth="0.5" opacity="0.4" strokeDasharray="1.2 2.4" />
        {id === "mobile" ? (
          <>
            <rect x="24" y="17" width="16" height="30" rx="3" />
            <path d="M30 43h4" />
            <path d="M44 24c2.6 2.2 4 5 4 8s-1.4 5.8-4 8" opacity="0.9" />
            <path d="M20 24c-2.6 2.2-4 5-4 8s1.4 5.8 4 8" opacity="0.9" />
          </>
        ) : id === "streaming" ? (
          <>
            <rect x="16" y="20" width="32" height="21" rx="2.5" />
            <path d="M29.5 26.5v8l7-4z" fill={GOLD} stroke="none" />
            <path d="M26 46h12" />
          </>
        ) : (
          <>
            <path d="M18 27h28l-3 16a2 2 0 0 1-2 1.6H23a2 2 0 0 1-2-1.6z" />
            <path d="M25 27l5-9M39 27l-5-9" />
            <path d="M27 32v8M32 32v8M37 32v8" opacity="0.8" />
          </>
        )}
      </svg>
    </span>
  );
}

/** The marks of the imaginary companies. Shapes and colours are our own; they stand for no real company. */
const MARKS: Record<string, { bg: string; draw: ReactNode }> = {
  "mobile-a": {
    bg: "#1F3F8F",
    draw: (
      <>
        <path d="M11 28v-4M17 28v-8M23 28V16M29 28V11" strokeWidth="3.2" />
      </>
    ),
  },
  "mobile-b": {
    bg: "#D9530B",
    draw: (
      <>
        <circle cx="20" cy="20" r="9" />
        <circle cx="20" cy="20" r="3" fill="#fff" stroke="none" />
      </>
    ),
  },
  "stream-a": {
    bg: "#5A2AA8",
    draw: <path d="M15 11.5v17l14-8.5z" fill="#fff" stroke="none" />,
  },
  "stream-b": {
    bg: "#B0243C",
    draw: (
      <>
        <path d="M10 24c3.5-7 7-7 10 0s6.5 7 10 0" />
        <path d="M10 16c3.5-7 7-7 10 0s6.5 7 10 0" opacity="0.6" />
      </>
    ),
  },
};

export function BrandMark({ mark, small = false }: { mark: string; small?: boolean }) {
  const m = MARKS[mark];
  if (!m) return null;
  const size = small ? 28 : 40;
  return (
    <span className={`demo-mark${small ? " is-small" : ""}`} aria-hidden>
      <svg viewBox="0 0 40 40" width={size} height={size} fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
        <rect width="40" height="40" fill={m.bg} stroke="none" />
        {m.draw}
      </svg>
    </span>
  );
}
