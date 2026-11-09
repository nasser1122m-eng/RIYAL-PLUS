import { useId } from "react";
import "./rayyan-face.css";

/**
 * Rayyan: a Riyal+ coin with a face — green coin, lime rim, the brand «+» as his spark, two soft
 * pill eyes that blink now and then (not under reduced motion). `thinking` makes the eyes look up.
 */
export function RayyanFace({ size = 40, thinking = false }: { size?: number; thinking?: boolean }) {
  const uid = useId().replace(/:/g, "");
  return (
    <svg className={`ry-face${thinking ? " is-thinking" : ""}`} width={size} height={size} viewBox="0 0 48 48" aria-hidden>
      <defs>
        <linearGradient id={`ryg${uid}`} x1="8" y1="6" x2="40" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#14805c" />
          <stop offset="1" stopColor="#073b2b" />
        </linearGradient>
      </defs>
      <circle cx="24" cy="25" r="20" fill={`url(#ryg${uid})`} />
      <circle cx="24" cy="25" r="17.2" fill="none" stroke="#d8ec74" strokeWidth="2" opacity=".9" />
      <g className="ry-eyes">
        <rect x="16.4" y="19" width="4.4" height="8.6" rx="2.2" fill="#fff" />
        <rect x="27.2" y="19" width="4.4" height="8.6" rx="2.2" fill="#fff" />
      </g>
      <path d="M18.5 31.2c3 2.6 8 2.6 11 0" stroke="#d8ec74" strokeWidth="2.4" strokeLinecap="round" fill="none" />
      <g className="ry-spark">
        <circle cx="38.5" cy="8.5" r="6.5" fill="#d8ec74" />
        <path d="M38.5 5.2v6.6M35.2 8.5h6.6" stroke="#073b2b" strokeWidth="2.2" strokeLinecap="round" />
      </g>
    </svg>
  );
}

