// The mark of ريال+ (12 Dec 2026): a coin carrying the riyal sign, with a plus on its left, so that it reads
// right to left as «ريال» then «+». It stands alone: the name is not written beside it.
// `tone="dark"` is for dark ground. `gap` is the colour of the ground, which cuts the ring around the plus.
export default function Logo({ className = "h-10 w-10", tone = "light", gap, title = "ريال+" }) {
  const dark = tone === "dark";
  const ring = dark ? "#B79CE0" : "#6B3FA0";
  const sign = dark ? "#FFFFFF" : "#2B1B4A";
  const ground = gap || (dark ? "#2B1B4A" : "#F6F1FC");
  return (
    <svg viewBox="0 0 38.4 38.4" className={className} role="img" aria-label={title} xmlns="http://www.w3.org/2000/svg">
      <circle cx="21" cy="21" r="16" fill="none" stroke={ring} strokeWidth="2.6" />
      <g transform="translate(10.2,10.2) scale(0.9)" fill="none" stroke={sign} strokeWidth="2.7" strokeLinecap="round" strokeLinejoin="round">
        <path d="m20 19.5-5.5 1.2" />
        <path d="M14.5 4v11.22a1 1 0 0 0 1.242.97L20 15.2" />
        <path d="m2.978 19.351 5.549-1.363A2 2 0 0 0 10 16V2" />
        <path d="M20 10 4 13.5" />
      </g>
      <circle cx="8" cy="8" r="7.2" fill="#EDC9AF" stroke={ground} strokeWidth="2" />
      <g stroke="#2B1B4A" strokeWidth="2.3" strokeLinecap="round">
        <path d="M5 8h6" />
        <path d="M8 5v6" />
      </g>
    </svg>
  );
}
