// One-off name fixes for cards added on 2026-11-07: the card type («مسبقة الدفع», «حساب») goes into the name,
// because the card page shows the name but not the summary; and no title repeats the issuer («… من X من X»).
// Only touches a row whose current name is exactly the old one. Dry run unless --apply.
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const { Client } = createRequire(path.join(root, "lib/db/package.json"))("pg");
const APPLY = process.argv.includes("--apply");
const FIX = [
  [
    "mobilypay-classic-card",
    "بطاقة موبايلي باي الكلاسيكية",
    "بطاقة موبايلي باي الكلاسيكية مسبقة الدفع"
  ],
  [
    "mobilypay-platinum-card",
    "بطاقة موبايلي باي البلاتينية",
    "بطاقة موبايلي باي البلاتينية مسبقة الدفع"
  ],
  [
    "mobilypay-signature-card",
    "بطاقة موبايلي باي سيجنتشر",
    "بطاقة موبايلي باي سيجنتشر مسبقة الدفع"
  ],
  [
    "urpay-platinum-card",
    "بطاقة urpay البلاتينية",
    "بطاقة urpay البلاتينية مسبقة الدفع"
  ],
  [
    "urpay-signature-card",
    "بطاقة urpay سيجنتشر",
    "بطاقة urpay سيجنتشر مسبقة الدفع"
  ],
  [
    "urpay-alahli-club-card",
    "بطاقة urpay نادي الأهلي",
    "بطاقة urpay نادي الأهلي مسبقة الدفع"
  ],
  [
    "tiqmo-platinum-card",
    "بطاقة تيكمو البلاتينية",
    "بطاقة تيكمو البلاتينية مسبقة الدفع"
  ],
  [
    "barq-visa-card",
    "بطاقة برق فيزا",
    "بطاقة برق فيزا مسبقة الدفع"
  ],
  [
    "d360-debit-card",
    "بطاقة D360 البنكية",
    "بطاقة حساب D360"
  ],
  [
    "saib-travel-card",
    "بطاقة السفر",
    "بطاقة السفر مسبقة الدفع"
  ],
  [
    "sab-umlaty-card",
    "بطاقة عملتي",
    "بطاقة عملتي مسبقة الدفع"
  ],
  [
    "bsf-my-currencies-card",
    "بطاقة عملاتي",
    "بطاقة عملاتي مسبقة الدفع"
  ],
  [
    "alinma-traveler-card",
    "بطاقة المسافر",
    "بطاقة المسافر مسبقة الدفع"
  ],
  [
    "sifi-corporate-business",
    "بطاقات الشركات من ساي فاي",
    "بطاقات الشركات"
  ]
];
const url = process.env.DATABASE_URL;
const db = new Client({ connectionString: url, ssl: url.includes("localhost") ? undefined : { rejectUnauthorized: false } });
db.on("error", (e) => console.error("[db]", e.message));
await db.connect();
try {
  if (APPLY) await db.query("begin");
  let n = 0;
  for (const [slug, from, to] of FIX) {
    const r = await db.query("select name_ar, image_url from credit_cards where slug = $1", [slug]);
    const cur = r.rows[0]?.name_ar;
    if (cur !== from) { console.log(`= ${slug}: name is «${cur}» — left as is`); continue; }
    n++;
    if (APPLY) await db.query("update credit_cards set name_ar = $2, image_alt_ar = case when image_url is null then null else $3 end, updated_at = now() where slug = $1", [slug, to, `صورة ${to}`]);
    console.log(`~ ${slug}: «${from}» → «${to}»`);
  }
  if (APPLY) await db.query("commit");
  console.log(`=== ${APPLY ? "APPLIED" : "DRY RUN"}: ${n} names ===`);
} catch (e) {
  if (APPLY) await db.query("rollback").catch(() => {});
  console.error("FAILED — nothing was written:", e.message); process.exitCode = 1;
} finally { await db.end().catch(() => {}); }
