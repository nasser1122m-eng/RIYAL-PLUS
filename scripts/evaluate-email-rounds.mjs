// Each round adds a labeled synthetic inbox set. No user data or network calls.
// Run "node scripts/evaluate-email-rounds.mjs 3" for one round, omit 3 for all.
import { readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";
import assert from "node:assert/strict";

const require = createRequire(new URL("../artifacts/api-server/package.json", import.meta.url));
const { build } = require("esbuild");
const src = new URL("../artifacts/qaren/src/lib/email-subscriptions.ts", import.meta.url);
const compiled = await build({entryPoints:[fileURLToPath(src)],bundle:true,platform:"node",format:"esm",write:false});
const {currentEmailSuggestions,parseEmail} = await import("data:text/javascript;base64," +
  Buffer.from(compiled.outputFiles[0].contents).toString("base64"));
const dir = new URL("./email-rounds/",import.meta.url);
const ids = process.argv.slice(2).map(v => Number(v));
const files = readdirSync(dir).filter(file => /^\d\d-.+\.mjs$/.test(file) && (!ids.length || ids.includes(+file.slice(0,2)))).sort();
assert.equal(files.length,ids.length || 10);
const today = "2027-04-15";
let total = 0, errors = 0, hidden = 0, leaked = 0, falsePaid = 0;
for (const file of files) {
  const {default: cases} = await import(new URL(file,dir));
  const labels = new Set();
  const wrong = [];
  for (const {label,messages,expected} of cases) {
    assert.ok(label && !labels.has(label) && messages.length && expected !== undefined);
    labels.add(label);
    const rows = messages.map((m,i) => parseEmail({id:String(i),account:"test@example.invalid",
      receivedAt:Date.parse(m.date + "T12:00:00Z"), ...m},today));
    const found = currentEmailSuggestions(rows,today);
    total++;
    if (expected === null) {
      hidden++;
      leaked += Number(found.length > 0);
    }
    const want = expected === null ? [] : Array.isArray(expected) ? expected : [expected];
    const result = found.map(row => ({ ...row,
      // Older versions exposed only the reason for the suggestion.
      paid: "paymentNoticeDate" in row ? !!row.paymentNoticeDate : ["charge","recurring"].includes(row.basis),
    }));
    const order = (a,b) => a.name.localeCompare(b.name) || a.status.localeCompare(b.status);
    const keys = want.slice().sort(order);
    const actual = result.sort(order).map((item,i) => Object.fromEntries(
      Object.keys(keys[i] ?? {name:0,status:0}).map(k=>[k,item[k]])));
    falsePaid += result.filter((r,i) => r.paid && (!keys[i] || keys[i].paid === false)).length;
    if (!isDeepStrictEqual(keys,actual)) wrong.push({label,expected:keys,actual});
  }
  console.log(file.slice(0,-4), cases.length - wrong.length + "/" + cases.length);
  for (const mismatch of wrong) console.log(JSON.stringify(mismatch));
  errors += wrong.length;
}
console.log(JSON.stringify({total,correct:total-errors,hidden,leaked,falsePaid}));
if (errors) process.exitCode = 1;
