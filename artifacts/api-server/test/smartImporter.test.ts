import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import JSZip from "jszip";
import * as XLSX from "xlsx";
import { eq } from "drizzle-orm";
import {
  db,
  banksTable,
  creditCardsTable,
  importJobsTable,
  importRowsTable,
  usersTable,
} from "@workspace/db";
import {
  deterministicRow,
  executeImport,
  naturalImportKey,
  normalize,
  parseOne,
  relationErrorMessage,
  incompleteRowMessage,
  effectiveImportFields,
} from "../src/lib/smartImporter";
import { cleanPdfText, extractPdfImages } from "../src/lib/pdfImages";
import { loadCatalog } from "../src/lib/catalog";
import { sortCards } from "../src/routes/cards";

// The test runs both from source (tsx) and as a bundle placed next to the
// package root, so look for the fixtures directory in both places.
const fixture = (name: string) => {
  const candidates = [
    resolve(__dirname, "fixtures", name),
    resolve(__dirname, "test/fixtures", name),
    resolve(process.cwd(), "artifacts/api-server/test/fixtures", name),
  ];
  const found = candidates.find((candidate) => existsSync(candidate));
  if (!found) throw new Error(`fixture not found: ${name}`);
  return readFileSync(found);
};
const PRESENTATION_FORMS = /[\uFB50-\uFDFF\uFE70-\uFEFF]/;

function textPdf(text: string): Buffer {
  const content = `BT\n/F1 18 Tf\n72 720 Td\n(${text}) Tj\nET`;
  const bodies = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${Buffer.byteLength(content)} >>\nstream\n${content}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  const offsets = [0];
  let pdf = "%PDF-1.4\n";
  for (let i = 0; i < bodies.length; i++) {
    offsets.push(Buffer.byteLength(pdf));
    pdf += `${i + 1} 0 obj\n${bodies[i]}\nendobj\n`;
  }
  const xrefOffset = Buffer.byteLength(pdf);
  pdf += `xref\n0 ${bodies.length + 1}\n0000000000 65535 f \n`;
  pdf += offsets.slice(1).map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join("");
  pdf += `trailer\n<< /Size ${bodies.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(pdf);
}

test("ينفذ استيراد بطاقة عربية ويُدخلها في الكتالوج والترتيب مباشرة", async () => {
  const slug = `smart-import-arabic-ranking-${process.pid}-${Date.now()}`;
  let userId: number | undefined;
  let jobId: number | undefined;

  try {
    const [bank] = await db
      .select({ id: banksTable.id })
      .from(banksTable)
      .where(eq(banksTable.slug, "alrajhi"))
      .limit(1);
    assert.ok(bank, "يجب أن تكون بيانات البنك التجريبية متاحة للاختبار");

    const csv = [
      "النوع,slug,البنك,الاسم,الاسم بالإنجليزية,network,tier,الرسوم السنوية,rating,cashbackRate,الفئات",
      `card,${slug},مصرف الراجحي,بطاقة الاختبار العربية للترتيب,Arabic Ranking Test Card,visa,signature,0,5,99,"cashback،سفر"`,
    ].join("\n");
    const parsed = await parseOne(Buffer.from(csv, "utf8"), "بطاقة-الترتيب.csv", "text/csv");
    const parsedRow = deterministicRow(parsed.rows[0]!);

    assert.equal(parsedRow.entityType, "card");
    assert.equal(parsedRow.fields.nameAr, "بطاقة الاختبار العربية للترتيب");
    assert.equal(parsedRow.fields.rating, 5);
    assert.equal(parsedRow.fields.cashbackRate, 99);

    const [user] = await db
      .insert(usersTable)
      .values({
        clerkId: `${slug}-user`,
        email: `${slug}@example.test`,
        displayName: "Smart importer test",
        role: "admin",
      })
      .returning({ id: usersTable.id });
    assert.ok(user);
    userId = user.id;

    const [job] = await db
      .insert(importJobsTable)
      .values({
        createdBy: user.id,
        fileName: "بطاقة-الترتيب.csv",
        contentType: "text/csv",
        fileSize: Buffer.byteLength(csv, "utf8"),
        objectPath: `/objects/uploads/imports/${slug}.csv`,
        entityType: "card",
        status: "ready",
        stage: "ready",
        progress: 100,
      })
      .returning({ id: importJobsTable.id });
    assert.ok(job);
    jobId = job.id;

    await db.insert(importRowsTable).values({
      jobId: job.id,
      rowNumber: 1,
      entityType: "card",
      operation: "create",
      included: true,
      rawRow: parsed.rows[0]!,
      proposedFields: { ...parsedRow.fields, bankId: bank.id },
      evidence: {},
      imageUrls: [],
    });

    const result = await executeImport(job.id, user.id);
    assert.equal(result.status, "completed");
    const resultJson = result.resultJson as { scoreSummary?: unknown } | null;
    assert.ok(Array.isArray(resultJson?.scoreSummary), "يجب أن تتضمن نتيجة الاستيراد ملخص التقييم");
    assert.equal(
      (resultJson!.scoreSummary as Array<{ top: Array<{ nameAr: string }> }>).some((rule) =>
        rule.top.some((card) => card.nameAr === "بطاقة الاختبار العربية للترتيب"),
      ),
      false,
      "لا تدخل البطاقة تقييماً مالياً دون معدلات الكسب ورسوم العملات اللازمة للحساب",
    );

    const catalog = await loadCatalog();
    const rankedCards = sortCards(catalog.cards, "cashback");
    const importedCard = catalog.cards.find((card) => card.slug === slug);
    assert.ok(importedCard, "يجب أن تظهر البطاقة المستوردة في الكتالوج العام");
    assert.ok(rankedCards.some((card) => card.id === importedCard.id), "تدخل البطاقة النشطة الترتيب");
    assert.equal(rankedCards[0]?.id, importedCard.id, "تُرتب البيانات مباشرة حسب عوامل الترتيب");
  } finally {
    if (jobId !== undefined) {
      await db.delete(importJobsTable).where(eq(importJobsTable.id, jobId));
    }
    await db.delete(creditCardsTable).where(eq(creditCardsTable.slug, slug));
    if (userId !== undefined) {
      await db.delete(usersTable).where(eq(usersTable.id, userId));
    }
  }
});

test("يقرأ ملف البطاقات العربي ويكشف التكرار ويربط صورة البطاقة", async () => {
  const csv = [
    "البنك,الاسم,الفئات,التقييم,الشبكة,المستوى",
    'مصرف الراجحي,بطاقة سفر النخبة,"سفر،صالات",4.8,Visa,Signature',
    'مصرف الراجحي,بطاقة بلاتينية,كاش باك,4.2,Visa,Platinum',
    'مصرف الراجحي,بطاقة سفر النخبة,"سفر،صالات",4.8,Visa,Signature',
  ].join("\n");
  const zip = new JSZip();
  zip.file("cards.csv", csv);
  zip.file("بطاقة سفر النخبة.png", Buffer.from("fixture-image"));

  const parsed = await parseOne(
    await zip.generateAsync({ type: "nodebuffer" }),
    "cards.zip",
    "application/zip",
  );
  const rows = parsed.rows.slice(0, 3).map(deterministicRow);
  const keys = rows.map((row) => naturalImportKey("card", row.fields));

  assert.equal(parsed.images.length, 1);
  assert.equal(parsed.rows.length, 3);
  assert.equal(rows[0].fields.nameAr, "بطاقة سفر النخبة");
  assert.deepEqual(rows[0].fields.categories, ["سفر", "صالات"]);
  assert.equal(rows[0].fields.rating, 4.8);
  assert.equal(keys[0], keys[2], "الصف المكرر يجب أن يملك نفس مفتاح البطاقة");
  assert.notEqual(keys[0], keys[1], "البطاقة الثانية يجب أن تبقى بطاقة مستقلة");
  assert.equal(
    normalize("بطاقة سفر النخبة"),
    normalize("بطاقة سفر النخبة.png".replace(/\.png$/, "")),
  );
});

test("يقرأ ملف CSV عربي مباشر بترميز UTF-8 مع BOM دون تشويه العناوين", async () => {
  const csv = "\uFEFFالبنك,الاسم,الرسوم السنوية,السنة الأولى مجاناً\nبنك الرياض,بطاقة الرياض الذهبية,300,نعم\n";
  const parsed = await parseOne(Buffer.from(csv, "utf8"), "cards.csv", "text/csv");
  const row = deterministicRow(parsed.rows[0]);
  assert.equal(parsed.rows.length, 1);
  assert.equal(row.fields.bankName, "بنك الرياض");
  assert.equal(row.fields.nameAr, "بطاقة الرياض الذهبية");
  assert.equal(row.fields.annualFee, 300);
});

test("يقرأ ملف Excel عربي ويحوّل أعمدة المنتجات الاستثمارية إلى حقول معروفة", async () => {
  const workbook = XLSX.utils.book_new();
  const sheet = XLSX.utils.aoa_to_sheet([
    ["المنصة", "اسم المنتج", "نوع الاستثمار", "العائد المتوقع", "المدة", "الحد الأدنى", "المخاطر", "متوافق مع الشريعة"],
    ["منصة سكوك", "صكوك التجزئة الأولى", "sukuk", "7% سنوياً", 12, 1000, "low", "نعم"],
  ]);
  XLSX.utils.book_append_sheet(workbook, sheet, "المنتجات");
  const buffer = XLSX.write(workbook, { type: "buffer", bookType: "xlsx" }) as Buffer;

  const parsed = await parseOne(
    buffer,
    "products.xlsx",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  );
  const row = deterministicRow(parsed.rows[0]);

  assert.equal(parsed.rows.length, 1);
  assert.equal(row.fields.platformName, "منصة سكوك");
  assert.equal(row.fields.nameAr, "صكوك التجزئة الأولى");
  assert.equal(row.fields.type, "sukuk");
  assert.equal(row.fields.expectedReturnAr, "7% سنوياً");
  assert.equal(row.fields.termMonths, 12);
  assert.equal(row.fields.minInvestment, 1000);
  assert.equal(row.fields.riskLevel, "low");
  assert.equal(row.fields.isShariaCompliant, true);
  assert.ok(naturalImportKey("product", { ...row.fields, platformId: 1 }));
});

test("يستخرج النص العربي من PDF ويعيد الحروف إلى صيغتها الطبيعية", async () => {
  const parsed = await parseOne(fixture("arabic-cards.pdf"), "arabic-cards.pdf", "application/pdf");
  assert.ok(parsed.rows.length > 0, "يجب أن يعيد PDF أسطرًا نصية");

  const text = cleanPdfText(parsed.text);
  const compact = text.replace(/[\t ]/g, "");
  assert.ok(!PRESENTATION_FORMS.test(text), "يجب ألا تبقى أشكال العرض العربية بعد التطبيع");
  assert.match(compact, /بنكالاختبار/, "اسم البنك العربي يجب أن يُقرأ من PDF");
  assert.match(compact, /بطاقةالاختبارالذهبية/, "اسم البطاقة العربي يجب أن يُقرأ من PDF");
  assert.match(compact, /visa/i);
  assert.equal(cleanPdfText(text), text, "التنظيف يجب أن يكون ثابتًا عند تكراره");
});

test("يستخرج صور البطاقات من PDF ويتجاهل الأيقونات الصغيرة", async () => {
  const images = await extractPdfImages(fixture("arabic-cards.pdf"));
  assert.equal(images.length, 2, "الملف يحتوي على صورتي بطاقة وأيقونة صغيرة واحدة");
  for (const image of images) {
    assert.equal(image.extension, "png");
    assert.equal(image.contentType, "image/png");
    assert.ok(image.width >= 80 && image.height >= 80);
    assert.ok(image.data.byteLength > 0);
    assert.match(image.name, /^pdf-page-\d+-image-\d+\.png$/);
  }
  assert.notEqual(images[0].name, images[1].name);
});

test("لا يتوقف استخراج صور PDF عند ملف تالف", async () => {
  const images = await extractPdfImages(Buffer.from("%PDF-1.4 not really a pdf"));
  assert.deepEqual(images, []);
});

test("يسمّي البنك أو الشركة أو المنصة غير الموجودة في رسالة الخطأ", () => {
  assert.match(
    relationErrorMessage("card", { nameAr: "بطاقة" }, { bankName: "بنك غير معروف" }) ?? "",
    /البنك «بنك غير معروف» غير موجود/,
  );
  assert.match(
    relationErrorMessage("offer", { titleAr: "عرض" }, { companyName: "متجر مجهول" }) ?? "",
    /الشركة «متجر مجهول» غير موجودة/,
  );
  assert.match(
    relationErrorMessage("product", { nameAr: "صك" }, { platformName: "منصة مجهولة" }) ?? "",
    /منصة الاستثمار «منصة مجهولة» غير موجودة/,
  );
  assert.equal(relationErrorMessage("card", { bankId: 3 }, { bankName: "بنك" }), null);
  assert.equal(relationErrorMessage("bank", { nameAr: "بنك" }, {}), null);
  assert.match(relationErrorMessage("card", {}, {}) ?? "", /لا توجد بيانات قابلة للاستيراد/);
  assert.equal(
    incompleteRowMessage("card", { bankId: 3, nameAr: "بطاقة", annualFee: 300 }),
    "الحقول الإلزامية الناقصة: المعرّف (slug)، الشبكة، المستوى",
  );
  assert.match(incompleteRowMessage("card", { nameAr: "بطاقة" }, { bankName: "بنك مجهول" }), /«بنك مجهول» غير موجود/);
});

test("reviewer overrides replace proposed values and a null override drops the key", () => {
  assert.deepEqual(
    effectiveImportFields({
      proposedFields: { nameAr: "بطاقة", annualFee: 300, network: "visa" },
      overrideFields: { annualFee: 350, network: null, tier: "gold" },
    }),
    { nameAr: "بطاقة", annualFee: 350, tier: "gold" },
  );
  assert.deepEqual(effectiveImportFields({ proposedFields: { nameAr: "بطاقة" }, overrideFields: null }), { nameAr: "بطاقة" });
});

test("يعيد ضم الحروف العربية المقطوعة بحسب أشكال العرض دون لمس الفواصل الحقيقية", () => {
  // ﺑ ﻄ ﺎ ﻗ ﺔ (initial/medial forms) then a real gap, then ا ﻟ ﺬ ﻫ ﺒ ﻴ ﺔ.
  const shaped = "\uFE91\t\uFEC4\t\uFE8E\t\uFED7\t\uFE94\t\u0627\t\uFEDF\t\uFEAC\t\uFEEB\t\uFE92\uFEF4\t\uFE94 visa\t300";
  assert.equal(cleanPdfText(shaped), "بطا قة الذ هبية visa 300");
  assert.equal(cleanPdfText("بطاقة\tذهبية"), "بطاقة ذهبية", "النص العادي يحتفظ بفواصله");
  assert.equal(cleanPdfText(cleanPdfText(shaped)), cleanPdfText(shaped));
});

test("يقرأ PDF نصيًا دون تهيئة PDF.js أو canvas عند تشغيل الخادم", async () => {
  const parsed = await parseOne(textPdf("Elite Travel Card"), "cards.pdf", "application/pdf");

  assert.match(parsed.text, /Elite Travel Card/);
  assert.equal(parsed.rows[0]?.text, "Elite Travel Card");
});

test("يكتشف PDF بلا نص ويعرض حالة OCR واضحة بدل اعتبار الملف مستوردًا", async () => {
  const parsed = await parseOne(textPdf(""), "scanned-cards.pdf", "application/pdf");

  assert.equal(parsed.text, "");
  assert.equal(parsed.rows[0]?.ocrMarker, true);
  assert.equal(parsed.ocr?.status, "unavailable");
  assert.match(parsed.ocr?.message ?? "", /OCR/);
});

test("يحافظ على خطأ PDF برسالة عربية قابلة لإعادة المحاولة", async () => {
  await assert.rejects(
    () => parseOne(Buffer.from("not a pdf"), "broken.pdf", "application/pdf"),
    /تعذر قراءة ملف PDF/,
  );
});
