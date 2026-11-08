import { useState } from 'react';

const COLORS = {
  charcoal: '#15151C',
  ivory: '#EFE8D8',
  amber: '#F2A33C',
  vermilion: '#FF4B26',
  dim: '#77778A',
  border: '#34343F',
  star: '#3B3B4C',
};

const stars = Array.from({ length: 60 }, (_, index) => index);
const barcodeWidths = [2, 1, 3, 1, 2, 1, 1, 4, 1, 2, 1, 3, 1, 1, 2, 1, 3, 1, 2, 1, 4, 1];

export default function SwissChildrensBookBackCover() {
  const [lit, setLit] = useState<Set<number>>(() => new Set([2, 7, 15, 21, 28, 39, 45, 51, 58]));

  const lightStar = (index: number) => {
    setLit((current) => {
      if (current.has(index)) return current;
      const next = new Set(current);
      next.add(index);
      return next;
    });
  };

  return (
    <main className="scbc-root">
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=DM+Mono:wght@400;500&family=Manrope:wght@300;400;500;700;800&display=swap" />
      <style>{`
        * { box-sizing: border-box; }
        .scbc-root { min-height: 100vh; background: ${COLORS.charcoal}; color: ${COLORS.ivory}; font-family: Manrope, sans-serif; display: grid; place-items: center; position: relative; overflow: hidden; padding: 70px 90px; }
        .scbc-root::after { content: ""; position: fixed; inset: 0; pointer-events: none; opacity: .24; background-image: radial-gradient(${COLORS.ivory} 0.45px, transparent .55px); background-size: 5px 5px; mix-blend-mode: soft-light; }
        .scbc-meta { font: 400 9px/1.4 "DM Mono", monospace; letter-spacing: .075em; text-transform: uppercase; }
        .scbc-vert { writing-mode: vertical-rl; transform: rotate(180deg); }
        .scbc-star { border: 0; background: none; padding: 0; color: ${COLORS.star}; line-height: 1; font: 500 14px/1 Manrope, sans-serif; transition: transform 300ms cubic-bezier(.2,.9,.3,1.4), color 300ms ease; cursor: crosshair; }
        .scbc-star:hover { transform: scale(1.5) rotate(20deg); }
        .scbc-blurb p { margin: 0; font-size: clamp(14px, 1.65vh, 17px); font-weight: 300; line-height: 1.54; letter-spacing: -.01em; }
        .scbc-bar { background: ${COLORS.ivory}; height: 100%; opacity: .9; transition: background .2s ease; }
        .scbc-barcode:hover .scbc-bar { background: ${COLORS.amber}; }
        @media (max-width: 740px) {
          .scbc-root { padding: 52px 30px; }
          .scbc-proof { display: none; }
          .scbc-cover { height: min(83vh, 690px) !important; }
          .scbc-blurb { max-width: 31ch !important; }
        }
      `}</style>

      <div className="scbc-proof scbc-meta" style={{ position: 'absolute', top: 28, left: 32, color: COLORS.dim }}>Astra Atelier — press proof</div>
      <div className="scbc-proof scbc-meta" style={{ position: 'absolute', top: 28, right: 32, color: COLORS.dim }}>Back cover · 170 × 240 mm</div>
      <div className="scbc-proof scbc-meta" style={{ position: 'absolute', bottom: 28, left: 32, color: COLORS.dim }}>One ground · three text tones</div>
      <div className="scbc-proof scbc-meta" style={{ position: 'absolute', bottom: 28, right: 32, color: COLORS.dim }}>Sheet 1 / 1</div>
      <div className="scbc-proof scbc-meta scbc-vert" style={{ position: 'absolute', left: 32, top: '50%', color: COLORS.dim }}>Holiday edition — Winter 2025 · The Magician archetype</div>
      <div className="scbc-proof scbc-meta scbc-vert" style={{ position: 'absolute', right: 32, top: '50%', color: COLORS.dim }}>A companion piece for Wonder to all.</div>

      <article className="scbc-cover" style={{ position: 'relative', height: 'min(88vh, 760px)', aspectRatio: '17 / 24', border: `1px solid ${COLORS.border}`, display: 'grid', gridTemplateRows: 'auto 1fr auto', overflow: 'visible' }}>
        {[
          { top: -22, left: -22, borderRight: `1px solid ${COLORS.dim}`, borderBottom: `1px solid ${COLORS.dim}` },
          { top: -22, right: -22, borderLeft: `1px solid ${COLORS.dim}`, borderBottom: `1px solid ${COLORS.dim}` },
          { bottom: -22, left: -22, borderRight: `1px solid ${COLORS.dim}`, borderTop: `1px solid ${COLORS.dim}` },
          { bottom: -22, right: -22, borderLeft: `1px solid ${COLORS.dim}`, borderTop: `1px solid ${COLORS.dim}` },
        ].map((corner, index) => <i key={index} aria-hidden="true" style={{ position: 'absolute', width: 14, height: 14, ...corner }} />)}

        <header style={{ padding: '20px 24px 16px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: 10, alignItems: 'baseline' }}>
            <div style={{ fontSize: 13, fontWeight: 800, letterSpacing: '.02em' }}>Astra Atelier</div>
            <div className="scbc-meta" style={{ color: COLORS.dim }}>Children&apos;s education</div>
            <div className="scbc-meta" style={{ color: COLORS.dim }}>Winter · 2025</div>
            <div className="scbc-meta" style={{ color: COLORS.amber, textAlign: 'right', fontWeight: 500 }}>Back matter</div>
          </div>
          <div style={{ height: 1, background: COLORS.border, marginTop: 16 }} />
        </header>

        <section style={{ padding: '0 24px 22px', display: 'grid', gridTemplateRows: 'minmax(110px, 29%) 1fr', minHeight: 0 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(12, 1fr)', alignContent: 'start', rowGap: 11, paddingTop: 5 }}>
            {stars.map((index) => (
              <button key={index} type="button" aria-label={`Light star ${index + 1}`} className="scbc-star" onMouseEnter={() => lightStar(index)} onFocus={() => lightStar(index)} style={{ color: lit.has(index) ? COLORS.amber : COLORS.star }}>
                ✶
              </button>
            ))}
          </div>
          <div className="scbc-blurb" style={{ borderTop: `1px solid ${COLORS.border}`, paddingTop: 'clamp(18px, 3.2vh, 32px)', alignSelf: 'stretch', display: 'flex', flexDirection: 'column', justifyContent: 'center', maxWidth: '34ch' }}>
            <h1 className="scbc-meta" style={{ color: COLORS.vermilion, margin: '0 0 19px', fontWeight: 500, lineHeight: 1.5 }}>
              From the Teachers, Tinkerers<br />&amp; Resident Magicians
            </h1>
            <p>Every lesson begins with a question small enough to carry in one pocket: what else could this be?</p>
            <p style={{ marginTop: 15 }}>Inside this winter issue, follow paper moons, borrowed shadows and the experiments that turn an ordinary afternoon sideways.</p>
            <p style={{ marginTop: 15, color: COLORS.dim }}>Made for young minds in motion — and the grown-ups lucky enough to keep pace.</p>
          </div>
        </section>

        <footer style={{ margin: '0 24px', minHeight: 120, borderTop: `1px solid ${COLORS.border}`, display: 'grid', gridTemplateColumns: '1fr auto', alignItems: 'end', padding: '15px 0 20px', gap: 12 }}>
          <div className="scbc-meta" style={{ color: COLORS.dim, alignSelf: 'end', lineHeight: 1.7 }}>Printed in a limited winter edition<br />Astra Atelier, 2025</div>
          <div style={{ textAlign: 'right', display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 8 }}>
            <span className="scbc-meta" style={{ color: COLORS.charcoal, background: COLORS.amber, padding: '5px 8px 4px', fontWeight: 500 }}>Vol. XII</span>
            <div className="scbc-barcode" style={{ height: 29, display: 'flex', alignItems: 'stretch', gap: 2 }}>
              {barcodeWidths.map((width, index) => <span key={index} className="scbc-bar" style={{ width }} />)}
            </div>
            <div className="scbc-meta" style={{ color: COLORS.dim, fontSize: 8 }}>ISBN 978-1-7342860-2-8</div>
          </div>
        </footer>
      </article>
    </main>
  );
}