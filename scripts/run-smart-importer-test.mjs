import { existsSync, unlinkSync } from "node:fs";
import { resolve } from "node:path";
import { spawnSync } from "node:child_process";

const root = resolve(process.cwd(), "../..");
const entry = resolve(root, "artifacts/api-server/test/smartImporter.test.ts");
const bundled = resolve(process.cwd(), ".tmp-smartImporter.test.cjs");

const build = spawnSync(
  "pnpm",
  [
    "exec",
    "esbuild",
    entry,
    "--bundle",
    "--platform=node",
    "--format=cjs",
    "--external:pino",
    "--external:pino-pretty",
    "--external:pino-http",
    "--external:pg",
    "--external:drizzle-orm",
    "--external:mammoth",
    "--external:@google-cloud/storage",
    // PDF parsing pulls in PDF.js and a native canvas binding; leave both to
    // Node's resolver instead of inlining them in the test bundle.
    "--external:pdf-parse",
    "--external:@napi-rs/canvas",
    `--outfile=${bundled}`,
  ],
  { cwd: root, stdio: "inherit" },
);

if (build.status !== 0) process.exit(build.status ?? 1);
const run = spawnSync("node", ["--test", bundled], {
  cwd: root,
  stdio: "inherit",
  env: {
    ...process.env,
    NODE_PATH: [resolve(root, "lib/db/node_modules"), process.env.NODE_PATH ?? ""]
      .filter(Boolean)
      .join(":"),
  },
});
if (existsSync(bundled)) unlinkSync(bundled);
process.exit(run.status ?? 1);