import { strict as assert } from "node:assert";
import { readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import test from "node:test";

const src = resolve("artifacts/qaren/src");
const read = (path: string) => readFileSync(path, "utf8");
const withoutComments = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, "");
const walk = (dir: string): string[] => readdirSync(dir, { withFileTypes: true })
  .flatMap(entry => entry.isDirectory() ? walk(join(dir, entry.name)) : [join(dir, entry.name)]);

test("homepage selectors never escape their page root", () => {
  const css = withoutComments(read(join(src, "components/rp/home.css")));
  // Each block prelude starts after the previous brace. Commas in :is() and
  // attribute strings are not selector separators.
  for (const match of css.matchAll(/([^{}]+)\{/g)) {
    const prelude = match[1].trim();
    if (prelude.startsWith("@")) continue;
    let depth = 0;
    let start = 0;
    const selectors: string[] = [];
    for (let i = 0; i < prelude.length; i++) {
      if ("([".includes(prelude[i])) depth++;
      if (")]".includes(prelude[i])) depth--;
      if (prelude[i] === "," && depth === 0) { selectors.push(prelude.slice(start, i)); start = i + 1; }
    }
    selectors.push(prelude.slice(start));
    for (const selector of selectors) assert.match(selector.trim(), /^\.rp-home(?:\b|[ .:#[])/, selector);
  }
});

test("public component sheets consume colour and radius tokens", () => {
  for (const name of ["public.css", "home.css"]) {
    const css = withoutComments(read(join(src, "components/rp", name)));
    assert.doesNotMatch(css, /#[\da-f]{3,8}\b|\b(?:rgba?|hsla?)\s*\(/i, name);
    assert.doesNotMatch(css, /(?:^|[;{])\s*border(?:-[\w-]+)?-radius\s*:[^;}]*\b(?:\d*\.?\d+)(?:px|rem|em|%)/im, name);
    const literalValues = css.replace(/var\([^)]*\)/g, "");
    assert.doesNotMatch(literalValues, /(?:^|[;{])\s*(?:color|background(?:-color)?|border(?:-[\w-]+)?(?:-color)?|outline(?:-color)?)\s*:[^;}]*\b(?:white|black|red|green|blue|gray|grey|orange|yellow|purple|pink|lime|navy|teal|aqua|silver|maroon|olive)\b/im, name);
  }
});

test("source contains no reference-brand palette", () => {
  // Assemble values so the guard's own source does not violate the invariant.
  const forbidden = new RegExp("#(?:" + ["006" + "642", "008" + "254", "8dc" + "63f"].join("|") + ")\\b", "i");
  for (const file of walk(src).filter(file => /\.(?:tsx?|css|json|svg)$/.test(file))) {
    assert.doesNotMatch(read(file), forbidden, file);
  }
});
