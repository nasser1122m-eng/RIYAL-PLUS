import { useEffect, useRef, useState } from "react";
import { Camera, Check } from "lucide-react";
import { KButton, KChip, KSheet } from "@/components/kit";
import { trackEvent } from "@/lib/analytics";
import { plainText } from "@/lib/bank-sms";
import { moneyAr, riyadhNow } from "@/lib/daily";
import { proveInvoice, shrinkPhoto } from "@/lib/deals-flow";
import type { InvoiceFields, Verdict } from "@/lib/deals";
import { parseReceiptQr, readReceiptPhoto } from "@/lib/receipt-qr";

/**
 * «صوّر فاتورتك» (26 Nov 2026, the owner's brief, §3). Three ways to the same four fields, in this order:
 *  1. the invoice's code: he photographs it with the phone's own camera (its picture picker, so the site asks for no
 *     camera permission) and the code is read on his device;
 *  2. the whole invoice's picture, when no code is found: with his word, the picture goes to our server and the
 *     picture-reading model for the reading only, and is not kept; he confirms or corrects what was read;
 *  3. by hand, when neither works.
 * Then he says which card he paid with, and the invoice is counted once: in his trial balance and as one purchase in
 * «صرفي اليومي» (lib/deals-flow.ts).
 */
export interface SheetCard {
  id: number;
  name: string;
}

/** A printed time as Riyadh's «2026-11-26T13:05». A time with a zone is turned; one without is taken as printed. */
const toRiyadh = (iso: string | null): string | null => {
  if (!iso) return null;
  if (/(Z|[+-]\d{2}:?\d{2})$/.test(iso)) {
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? null : riyadhNow(d);
  }
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(iso) ? iso.slice(0, 16) : /^\d{4}-\d{2}-\d{2}$/.test(iso) ? `${iso}T12:00` : null;
};

type Step = "read" | "confirm" | "card" | "done";

export function InvoiceSheet({ open, onOpenChange, cards, hasWallet, startCode, onDone }: { open: boolean; onOpenChange: (v: boolean) => void; cards: SheetCard[]; /** He has cards in «بطاقاتي», even while their names are still loading. */ hasWallet: boolean; startCode?: string | null; onDone: () => void }) {
  const [step, setStep] = useState<Step>("read");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [typing, setTyping] = useState(false);
  const [code, setCode] = useState("");
  const [fields, setFields] = useState<InvoiceFields | null>(null);
  const [seller, setSeller] = useState("");
  const [total, setTotal] = useState("");
  const [when, setWhen] = useState("");
  const [cardId, setCardId] = useState<number | null | undefined>(undefined);
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [missing, setMissing] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const take = (f: InvoiceFields) => {
    setFields({ ...f, issuedAt: toRiyadh(f.issuedAt) });
    setNote(null);
    if (!hasWallet) return finish({ ...f, issuedAt: toRiyadh(f.issuedAt) }, null);
    setStep("card");
  };
  const readCode = (text: string): boolean => {
    const got = parseReceiptQr(plainText(text));
    if (!got) return false;
    take(got);
    return true;
  };

  useEffect(() => {
    if (!open) return;
    setStep("read");
    setBusy(false);
    setNote(null);
    setPhoto(null);
    setTyping(false);
    setCode("");
    setFields(null);
    setCardId(undefined);
    setVerdict(null);
    setMissing(false);
    if (startCode && !readCode(startCode)) setNote("الرمز التجريبي ما انقرأ.");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const toConfirm = (f: Partial<InvoiceFields>) => {
    setFields({ sellerName: f.sellerName ?? "", vatNumber: f.vatNumber ?? null, issuedAt: toRiyadh(f.issuedAt ?? null), total: f.total ?? 0 });
    setSeller(f.sellerName ?? "");
    setTotal(f.total ? String(f.total) : "");
    setWhen(toRiyadh(f.issuedAt ?? null) ?? riyadhNow());
    setMissing(false);
    setStep("confirm");
  };

  const onPhoto = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setNote(null);
    const read = await readReceiptPhoto(file).catch(() => ({ ok: false as const, reason: "no_code" as const }));
    setBusy(false);
    if (read.ok) {
      trackEvent("deals_invoice_read", { way: "code" });
      return take(read.fields);
    }
    if (read.reason === "not_invoice") return setNote("الرمز اللي في الصورة ما هو رمز فاتورة ضريبية. صوّر الرمز اللي في أسفل الفاتورة.");
    setPhoto(file);
  };

  const readPicture = async () => {
    if (!photo) return;
    setBusy(true);
    const image = await shrinkPhoto(photo);
    const reply = image
      ? await fetch("/api/deals/read-invoice", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ image }) })
          .then(async (r) => ({ ok: r.ok, body: (await r.json().catch(() => ({}))) as { fields?: InvoiceFields; messageAr?: string } }))
          .catch(() => ({ ok: false, body: {} as { fields?: InvoiceFields; messageAr?: string } }))
      : { ok: false, body: {} as { fields?: InvoiceFields; messageAr?: string } };
    setBusy(false);
    setPhoto(null);
    trackEvent("deals_invoice_read", { way: reply.ok ? "picture" : "picture_failed" });
    if (reply.ok && reply.body.fields) {
      setNote("هذا اللي قرأناه من الصورة. تأكد منه وعدّل الغلط.");
      return toConfirm(reply.body.fields);
    }
    setNote(reply.body.messageAr ?? "ما قدرنا نقرأ الفاتورة من الصورة. اكتب بياناتها بيدك.");
    toConfirm({});
  };

  const confirm = () => {
    const n = Number(plainText(total).replace(/,/g, ""));
    if (!seller.trim() || !(n > 0) || n > 1_000_000 || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(when)) return setMissing(true);
    const f: InvoiceFields = { sellerName: seller.trim().slice(0, 80), vatNumber: fields?.vatNumber ?? null, issuedAt: when.slice(0, 16), total: Math.round(n * 100) / 100 };
    setFields(f);
    setNote(null);
    if (!hasWallet) return finish(f, null);
    setStep("card");
  };

  const finish = (f: InvoiceFields, card: number | null) => {
    const v = proveInvoice(f, card);
    setVerdict(v);
    setStep("done");
    trackEvent("deals_invoice", { result: v.ok ? (v.partner ? "partner" : "any") : v.reason });
    if (v.ok) onDone();
  };

  return (
    <KSheet
      open={open}
      onOpenChange={onOpenChange}
      title="صوّر فاتورتك وخذ كاش باك"
      foot={
        step === "confirm" ? (
          <KButton block onClick={confirm} testId="button-invoice-confirm">
            أكّد البيانات
          </KButton>
        ) : step === "card" && fields ? (
          <KButton block onClick={() => (cardId === undefined ? setMissing(true) : finish(fields, cardId))} testId="button-invoice-add">
            أضف لرصيدي
          </KButton>
        ) : step === "done" ? (
          <KButton block variant="secondary" onClick={() => onOpenChange(false)} testId="button-invoice-close">
            تم
          </KButton>
        ) : undefined
      }
    >
      {note ? (
        <p className="dy-note" data-testid="invoice-note">
          {note}
        </p>
      ) : null}
      {step === "read" ? (
        <div className="dy-form" data-testid="invoice-read">
          <p className="dy-form-lead">صوّر رمز QR اللي في أسفل الفاتورة. نقرأه على جهازك، والصورة ما تنحفظ.</p>
          <input ref={input} type="file" accept="image/*" capture="environment" hidden onChange={(e) => (onPhoto(e.target.files?.[0]), (e.target.value = ""))} data-testid="input-invoice-photo" />
          <KButton block disabled={busy} onClick={() => input.current?.click()} testId="button-invoice-photo">
            <Camera aria-hidden />
            {busy ? "نقرأ الصورة…" : "صوّر رمز الفاتورة"}
          </KButton>
          {photo ? (
            <div className="dl-ask" data-testid="invoice-ask-picture">
              <p>
                <b>ما لقينا رمز الفاتورة في الصورة.</b>
              </p>
              <p>لو الصورة للفاتورة كاملة نقرأها منها: الصورة تنرسل لخادمنا ولخدمة قراءة الصور للقراءة فقط، وما تنحفظ عندنا.</p>
              <KButton block variant="secondary" disabled={busy} onClick={readPicture} testId="button-invoice-picture">
                {busy ? "نقرأ الفاتورة…" : "اقرأ الفاتورة من الصورة"}
              </KButton>
            </div>
          ) : null}
          {typing ? (
            <label className="dy-field">
              <span>نص رمز الفاتورة</span>
              <textarea className="dy-paste" rows={3} dir="ltr" value={code} onChange={(e) => setCode(e.target.value)} data-testid="input-invoice-code" />
              <KButton variant="secondary" disabled={code.trim().length < 8} onClick={() => !readCode(code) && setNote("النص ما هو رمز فاتورة ضريبية.")} testId="button-invoice-code">
                اقرأ الرمز
              </KButton>
            </label>
          ) : null}
          <div className="dl-links">
            <KButton variant="link" onClick={() => toConfirm({})} testId="button-invoice-manual">
              أكتب بيانات الفاتورة بيدي
            </KButton>
            {!typing ? (
              <KButton variant="link" onClick={() => setTyping(true)} testId="button-invoice-typing">
                عندي نص الرمز
              </KButton>
            ) : null}
          </div>
        </div>
      ) : null}
      {step === "confirm" ? (
        <div className="dy-form" data-testid="invoice-confirm">
          <label className={`dy-field${missing && !seller.trim() ? " is-bad" : ""}`}>
            <span>اسم البائع</span>
            <span className="dy-input">
              <input value={seller} onChange={(e) => setSeller(e.target.value)} maxLength={80} data-testid="input-invoice-seller" />
            </span>
          </label>
          <label className={`dy-field${missing && !(Number(plainText(total).replace(/,/g, "")) > 0) ? " is-bad" : ""}`}>
            <span>المجموع بالضريبة</span>
            <span className="dy-input">
              <input inputMode="decimal" value={total} onChange={(e) => setTotal(e.target.value)} placeholder="0" data-testid="input-invoice-total" />
              <small>ريال</small>
            </span>
          </label>
          <label className="dy-field">
            <span>تاريخ الفاتورة ووقتها</span>
            <span className="dy-input">
              <input type="datetime-local" value={when} max={riyadhNow()} onChange={(e) => setWhen(e.target.value.slice(0, 16))} data-testid="input-invoice-when" />
            </span>
          </label>
          {fields?.vatNumber ? <p className="dy-form-lead">الرقم الضريبي: {fields.vatNumber}</p> : null}
          {missing ? <p className="dy-bad">اكتب اسم البائع والمجموع والتاريخ.</p> : null}
        </div>
      ) : null}
      {step === "card" && fields ? (
        <div className="dy-form" data-testid="invoice-card">
          <p className="dy-form-lead">
            <b>{fields.sellerName}</b>، {moneyAr(fields.total)} ريال
          </p>
          <div className={`dy-field${missing && cardId === undefined ? " is-bad" : ""}`} role="group" aria-label="البطاقة">
            <span>بأي بطاقة دفعت؟</span>
            <div className="k-chips">
              {cards.map((c) => (
                <KChip key={c.id} as="radio" chosen={cardId === c.id} onClick={() => setCardId(c.id)} testId={`chip-invoice-card-${c.id}`}>
                  {c.name}
                </KChip>
              ))}
              <KChip as="radio" chosen={cardId === null} onClick={() => setCardId(null)} testId="chip-invoice-cash">
                كاش
              </KChip>
            </div>
            {missing && cardId === undefined ? <span className="dy-bad">اختر البطاقة</span> : null}
          </div>
        </div>
      ) : null}
      {step === "done" && verdict ? (
        verdict.ok ? (
          <div className="dl-done" data-testid="invoice-done">
            <span className="dy-tick">
              <Check aria-hidden />
            </span>
            <p className="dl-done-figure">أضفنا {moneyAr(verdict.entry.sar)} ريال لرصيدك</p>
            <p>
              {verdict.entry.place}
              {verdict.entry.trial ? "، تجريبي: 1% على أي فاتورة صحيحة" : ""}.
            </p>
            <p>وسجّلناها عملية وحدة في «صرفي اليومي».</p>
          </div>
        ) : (
          <div className="dl-done is-refused" data-testid="invoice-refused">
            <p className="dl-done-figure">{verdict.messageAr}</p>
          </div>
        )
      ) : null}
    </KSheet>
  );
}
