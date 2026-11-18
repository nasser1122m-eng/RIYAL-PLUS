/** The Riyal+ coin as Design draws it (board 14): gold, with the «+». */
export function PointsCoin({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className="csp-coin" style={{ flex: "none" }}>
      <circle cx="12" cy="12" r="10.5" fill="#F4B740" stroke="#9A6400" strokeWidth="1.5" />
      <path d="M12 7.5v9M7.5 12h9" stroke="#5A3C00" strokeWidth="2.4" strokeLinecap="round" fill="none" />
    </svg>
  );
}
