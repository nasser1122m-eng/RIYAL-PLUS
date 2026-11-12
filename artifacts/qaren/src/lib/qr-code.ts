/**
 * A small QR code maker for the shop's table code: byte mode, error correction M, versions 1–6 (up to 106
 * bytes, enough for a link). Written here because the page must draw the code itself, with nothing loaded
 * from another site. Follows ISO/IEC 18004; the output is checked by decoding it in the tests' tooling.
 */
const TOTAL = [26, 44, 70, 100, 134, 172];
const EC_PER_BLOCK = [10, 16, 26, 18, 24, 16];
const BLOCKS = [1, 1, 1, 2, 2, 4];

function gfMul(x: number, y: number): number {
  let z = 0;
  for (let i = 7; i >= 0; i--) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d);
    z ^= ((y >>> i) & 1) * x;
  }
  return z & 0xff;
}
function rsDivisor(degree: number): number[] {
  const result = new Array<number>(degree).fill(0);
  result[degree - 1] = 1;
  let root = 1;
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < degree; j++) {
      result[j] = gfMul(result[j], root);
      if (j + 1 < degree) result[j] ^= result[j + 1];
    }
    root = gfMul(root, 0x02);
  }
  return result;
}
function rsRemainder(data: number[], divisor: number[]): number[] {
  const result = divisor.map(() => 0);
  for (const b of data) {
    const factor = b ^ result.shift()!;
    result.push(0);
    divisor.forEach((coef, i) => (result[i] ^= gfMul(coef, factor)));
  }
  return result;
}

/** The modules of the code: true is dark. Throws when the text is too long for version 6. */
export function qrModules(text: string): boolean[][] {
  const bytes = Array.from(new TextEncoder().encode(text));
  const version = [1, 2, 3, 4, 5, 6].find((v) => bytes.length <= TOTAL[v - 1] - EC_PER_BLOCK[v - 1] * BLOCKS[v - 1] - 2);
  if (!version) throw new Error("text too long for a table code");
  const v = version - 1;
  const size = 17 + 4 * version;
  const dataLen = TOTAL[v] - EC_PER_BLOCK[v] * BLOCKS[v];

  // ---- the data codewords: mode, length, bytes, terminator, padding
  const bits: number[] = [];
  const push = (value: number, length: number) => {
    for (let i = length - 1; i >= 0; i--) bits.push((value >>> i) & 1);
  };
  push(0b0100, 4);
  push(bytes.length, 8);
  for (const b of bytes) push(b, 8);
  push(0, Math.min(4, dataLen * 8 - bits.length));
  push(0, (8 - (bits.length % 8)) % 8);
  for (let pad = 0xec; bits.length < dataLen * 8; pad ^= 0xec ^ 0x11) push(pad, 8);
  const data: number[] = [];
  for (let i = 0; i < bits.length; i += 8) data.push(bits.slice(i, i + 8).reduce((acc, b) => (acc << 1) | b, 0));

  // ---- error correction per block, then interleave
  const blockLen = dataLen / BLOCKS[v];
  const divisor = rsDivisor(EC_PER_BLOCK[v]);
  const blocks = Array.from({ length: BLOCKS[v] }, (_, i) => {
    const chunk = data.slice(i * blockLen, (i + 1) * blockLen);
    return { chunk, ec: rsRemainder(chunk, divisor) };
  });
  const stream: number[] = [];
  for (let i = 0; i < blockLen; i++) for (const b of blocks) stream.push(b.chunk[i]);
  for (let i = 0; i < EC_PER_BLOCK[v]; i++) for (const b of blocks) stream.push(b.ec[i]);

  // ---- function patterns
  const modules = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
  const isFunction = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
  const setFn = (x: number, y: number, dark: boolean) => {
    modules[y][x] = dark;
    isFunction[y][x] = true;
  };
  for (let i = 0; i < size; i++) {
    setFn(6, i, i % 2 === 0);
    setFn(i, 6, i % 2 === 0);
  }
  for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]])
    for (let dy = -4; dy <= 4; dy++)
      for (let dx = -4; dx <= 4; dx++) {
        const x = cx + dx;
        const y = cy + dy;
        const dist = Math.max(Math.abs(dx), Math.abs(dy));
        if (x >= 0 && x < size && y >= 0 && y < size) setFn(x, y, dist !== 2 && dist !== 4);
      }
  if (version >= 2) {
    const c = size - 7;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) setFn(c + dx, c + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
  }
  const drawFormat = (mask: number) => {
    const fmt = mask; // error correction M has format bits 00
    let rem = fmt;
    for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    const word = ((fmt << 10) | rem) ^ 0x5412;
    const bit = (i: number) => ((word >>> i) & 1) !== 0;
    for (let i = 0; i <= 5; i++) setFn(8, i, bit(i));
    setFn(8, 7, bit(6));
    setFn(8, 8, bit(7));
    setFn(7, 8, bit(8));
    for (let i = 9; i < 15; i++) setFn(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) setFn(size - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i++) setFn(8, size - 15 + i, bit(i));
    setFn(8, size - 8, true);
  };
  drawFormat(0);

  // ---- the codewords, in the zigzag from the bottom right
  let n = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert++)
      for (let j = 0; j < 2; j++) {
        const x = right - j;
        const upward = ((right + 1) & 2) === 0;
        const y = upward ? size - 1 - vert : vert;
        if (!isFunction[y][x] && n < stream.length * 8) {
          modules[y][x] = ((stream[n >>> 3] >>> (7 - (n & 7))) & 1) !== 0;
          n++;
        }
      }
  }

  // ---- the mask with the lowest penalty
  const flips = (mask: number, x: number, y: number): boolean => {
    switch (mask) {
      case 0: return (x + y) % 2 === 0;
      case 1: return y % 2 === 0;
      case 2: return x % 3 === 0;
      case 3: return (x + y) % 3 === 0;
      case 4: return (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0;
      case 5: return ((x * y) % 2) + ((x * y) % 3) === 0;
      case 6: return (((x * y) % 2) + ((x * y) % 3)) % 2 === 0;
      default: return (((x + y) % 2) + ((x * y) % 3)) % 2 === 0;
    }
  };
  const applyMask = (mask: number) => {
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (!isFunction[y][x] && flips(mask, x, y)) modules[y][x] = !modules[y][x];
  };
  const penalty = (): number => {
    let score = 0;
    const lines = [modules, modules[0].map((_, x) => modules.map((row) => row[x]))];
    for (const grid of lines)
      for (const row of grid) {
        let run = 1;
        for (let i = 1; i <= size; i++) {
          if (i < size && row[i] === row[i - 1]) run++;
          else {
            if (run >= 5) score += run - 2;
            run = 1;
          }
        }
        const text = row.map((d) => (d ? "1" : "0")).join("");
        for (const pattern of ["10111010000", "00001011101"]) for (let at = text.indexOf(pattern); at !== -1; at = text.indexOf(pattern, at + 1)) score += 40;
      }
    for (let y = 0; y < size - 1; y++)
      for (let x = 0; x < size - 1; x++) if (modules[y][x] === modules[y][x + 1] && modules[y][x] === modules[y + 1][x] && modules[y][x] === modules[y + 1][x + 1]) score += 3;
    const dark = modules.reduce((sum, row) => sum + row.filter(Boolean).length, 0);
    const total = size * size;
    score += (Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1) * 10;
    return score;
  };
  let best = 0;
  let bestScore = Infinity;
  for (let mask = 0; mask < 8; mask++) {
    applyMask(mask);
    drawFormat(mask);
    const score = penalty();
    if (score < bestScore) {
      bestScore = score;
      best = mask;
    }
    applyMask(mask); // masking twice undoes it
  }
  applyMask(best);
  drawFormat(best);
  return modules;
}

/** The code as one SVG path on a square of `size` units, with the quiet zone included. */
export function qrSvg(text: string, quiet = 4): { size: number; path: string } {
  const modules = qrModules(text);
  let path = "";
  modules.forEach((row, y) => row.forEach((dark, x) => {
    if (dark) path += `M${x + quiet},${y + quiet}h1v1h-1z`;
  }));
  return { size: modules.length + quiet * 2, path };
}
