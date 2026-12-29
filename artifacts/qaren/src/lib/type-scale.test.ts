// 29 Dec 2026, the owner asked for the pages to read more easily. Two rules came out of it, and this file keeps them:
// words are written in five sizes and never under 13, and nothing is written in white on the orange.
// The big figures (26 and up) are pictures of a number and keep their own sizes.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

// The tests are bundled into a folder inside the app before they run (scripts/run-qaren-lib-tests.mjs),
// so the pages are one step up from wherever this file ends up.
const SRC = join(__dirname, "..", "src");
const WORDS = [13, 15, 17, 20, 24];
const FIGURES_FROM = 26;

const pages = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    // .base44 is the old copy of the app: nothing opens it.
    if (name === ".base44" || name === "node_modules") return [];
    if (statSync(path).isDirectory()) return pages(path);
    return /\.(jsx|tsx|css)$/.test(name) ? [path] : [];
  });

const files = pages(SRC).map((path) => ({ name: relative(SRC, path), text: readFileSync(path, "utf8") }));

describe("how the pages read", () => {
  it("finds the pages", () => {
    assert.ok(files.length > 20);
  });

  it("writes words in five sizes, none under 13", () => {
    const off: string[] = [];
    for (const file of files) {
      for (const match of file.text.matchAll(/text-\[([0-9.]+)px\]/g)) {
        const size = Number(match[1]);
        if (size < FIGURES_FROM && !WORDS.includes(size)) off.push(`${file.name}: ${match[0]}`);
      }
      // Tailwind's own names for sizes (text-xs is 12) stay out, so one scale is the only scale.
      for (const match of file.text.matchAll(/(?<![\w-])text-(xs|sm|base|lg)(?![\w-])/g)) off.push(`${file.name}: ${match[0]}`);
    }
    assert.deepEqual(off, []);
  });

  it("writes nothing in white on the orange", () => {
    const off: string[] = [];
    for (const file of files) {
      file.text.split("\n").forEach((line, index) => {
        // One class list at a time: the orange ground and white words in the same list.
        for (const list of line.match(/"[^"]*"|`[^`]*`/g) || []) {
          if (/(?<![\w:-])bg-brand(?![\w-])/.test(list) && /(?<![\w:-])text-white(?![\w/-])/.test(list)) off.push(`${file.name}:${index + 1}`);
        }
      });
    }
    assert.deepEqual(off, []);
  });
});
