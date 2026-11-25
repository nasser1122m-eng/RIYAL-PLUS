// A guilloché band as a small repeating SVG tile: phase-shifted waves of two frequencies, the way a note's border is engraved.
function band(stroke, opacity, W = 56, H = 16) {
  const mid = H / 2, paths = [];
  const wave = (amp, period, phase) => { let d = ''; for (let x = -period; x <= W + period; x += period / 2) { const x0 = x + phase; d += (d ? ' ' : 'M') + (d ? `Q${(x0 - period / 4).toFixed(2)} ${(mid + ((Math.round((x + period) / (period / 2)) % 2) ? -amp : amp)).toFixed(2)} ${x0.toFixed(2)} ${mid}` : `${x0.toFixed(2)} ${mid}`); } return d; };
  for (let j = 0; j < 7; j++) paths.push(wave(mid - 1.2, W, (j / 7) * W));
  for (let j = 0; j < 4; j++) paths.push(wave(mid * 0.45, W / 2, (j / 4) * (W / 2)));
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='${W}' height='${H}' viewBox='0 0 ${W} ${H}'><g fill='none' stroke='${stroke}' stroke-width='.6' stroke-opacity='${opacity}'>${paths.map((d) => `<path d='${d}'/>`).join('')}<path d='M0 .5H${W}M0 ${H - 0.5}H${W}' stroke-width='1'/></g></svg>`;
  return 'url("data:image/svg+xml,' + svg.replace(/#/g, '%23').replace(/</g, '%3C').replace(/>/g, '%3E') + '")';
}
const out = `  --seal-band-gold: ${band('#E6C66E', 0.9)};\n  --seal-band-ink: ${band('#0A2A20', 0.55)};\n`;
require('fs').writeFileSync(__dirname + '/band.css.txt', out);
console.log(out.length);
