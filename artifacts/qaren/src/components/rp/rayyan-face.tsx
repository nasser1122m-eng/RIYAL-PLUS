import "./rayyan-face.css";

/**
 * The mark of «اسأل ريال+» (22 Nov 2026, «صافي»: no drawings and no characters). It was a coin with a face that
 * blinked; it is the brand's own «+» on the one green, and `thinking` breathes it gently (not under reduced motion).
 * The name of the component stays, so every place that draws the assistant changes with it.
 */
export function RayyanFace({ size = 40, thinking = false }: { size?: number; thinking?: boolean }) {
  return (
    <svg className={`ry-face${thinking ? " is-thinking" : ""}`} width={size} height={size} viewBox="0 0 48 48" aria-hidden>
      <circle cx="24" cy="24" r="22" fill="var(--sf-green, #0A7A50)" />
      <path className="ry-plus" d="M24 14.5v19M14.5 24h19" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" fill="none" />
    </svg>
  );
}
