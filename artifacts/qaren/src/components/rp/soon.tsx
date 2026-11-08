import "./soon.css";

/**
 * The yellow «قريباً» ribbon on a section that is switched off (lib/features.ts). Inline next to a menu label,
 * or pinned to a tile's corner with `corner`. Decorative for the eye, spoken once for screen readers.
 */
export function SoonRibbon({ corner }: { corner?: boolean }) {
  return <span className={`rp-soon${corner ? " rp-soon--corner" : ""}`} data-testid="ribbon-soon">قريباً</span>;
}
