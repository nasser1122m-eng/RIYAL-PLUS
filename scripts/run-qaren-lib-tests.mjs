// Bundles every `src/lib/*.test.ts` of the web app for Node and runs them with
// the built-in test runner. The lib helpers are pure (no React, no DOM), so
// they can be checked without a browser.
import { existsSync, readdirSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import { spawnSync } from "node:child_process";

const root = resolve(process.cwd(), "../..");
const libDir = resolve(root, "artifacts/qaren/src/lib");
const entries = readdirSync(libDir)
  .filter((file) => file.endsWith(".test.ts"))
  .sort()
  .map((file) => resolve(libDir, file));
if (entries.length === 0) {
  console.error("No src/lib/*.test.ts files found.");
  process.exit(1);
}

const outDir = resolve(process.cwd(), ".tmp-lib-tests");
rmSync(outDir, { recursive: true, force: true });
const build = spawnSync(
  "pnpm",
  [
    "--filter",
    "@workspace/api-server",
    "exec",
    "esbuild",
    ...entries,
    "--bundle",
    "--platform=node",
    "--format=cjs",
    `--outdir=${outDir}`,
    "--out-extension:.js=.cjs",
  ],
  { cwd: root, stdio: "inherit" },
);

if (build.status !== 0) process.exit(build.status ?? 1);
const bundled = readdirSync(outDir)
  .filter((file) => file.endsWith(".cjs"))
  .map((file) => resolve(outDir, file));
const run = spawnSync("node", ["--test", ...bundled], { cwd: root, stdio: "inherit" });
if (existsSync(outDir)) rmSync(outDir, { recursive: true, force: true });
process.exit(run.status ?? 1);
