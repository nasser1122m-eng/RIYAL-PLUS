import { useState } from "react";
import { AdminPage } from "@/components/admin/shell";
import { plainText } from "@/lib/bank-sms";
import { DEMO_SHOPS, encodeInvoiceCode, per100Ar } from "@/lib/deals";

/**
 * «رمز فاتورة تجريبي» for «عروضي» (26 Nov 2026, the owner's brief, §7): makes an invoice code for one of the trial's
 * partner shops with an amount we choose, so the whole round (read, add to the balance, one purchase in «صرفي
 * اليومي») can be tried without a real purchase. The code is the same layout a real invoice carries; the shop and
 * its tax number are the trial's made-up ones. «جرّب هذا الرمز» hands it to «عروضي» in this browser.
 */
const partners = DEMO_SHOPS.filter((s) => s.extraPct > 0);

export default function AdminDealsTest() {
  const [shopId, setShopId] = useState(partners[0]!.id);
  const [amount, setAmount] = useState("400");
  const [code, setCode] = useState("");
  const shop = partners.find((s) => s.id === shopId) ?? partners[0]!;
  const total = Number(plainText(amount).replace(/,/g, ""));
  const valid = Number.isFinite(total) && total > 0 && total <= 1_000_000;
  const make = () => valid && setCode(encodeInvoiceCode({ sellerName: shop.name, vatNumber: shop.vat as string, issuedAt: new Date().toISOString().slice(0, 19) + "Z", total }));
  return (
    <AdminPage path="/admin/deals-test" title="رمز فاتورة تجريبي" description="لتجربة «عروضي»: رمز فاتورة لمحل شريك تجريبي بمبلغ تختاره. البيانات كلها تجريبية.">
      <div className="max-w-xl space-y-4" dir="rtl" data-testid="admin-deals-test">
        <label className="block space-y-1">
          <span className="text-sm font-semibold">المحل الشريك (تجريبي)</span>
          <select className="block w-full rounded-md border px-3 py-3 text-base" value={shopId} onChange={(e) => (setShopId(e.target.value), setCode(""))} data-testid="select-test-shop">
            {partners.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}، ريال+ إضافي {per100Ar(s.extraPct)}
              </option>
            ))}
          </select>
        </label>
        <label className="block space-y-1">
          <span className="text-sm font-semibold">مجموع الفاتورة بالريال</span>
          <input className="block w-full rounded-md border px-3 py-3 text-base" inputMode="decimal" value={amount} onChange={(e) => (setAmount(e.target.value), setCode(""))} data-testid="input-test-amount" />
        </label>
        <button type="button" className="min-h-[44px] rounded-md bg-primary px-4 py-2 text-base font-bold text-primary-foreground disabled:opacity-50" disabled={!valid} onClick={make} data-testid="button-test-make">
          ولّد الرمز
        </button>
        {code ? (
          <div className="space-y-3">
            <p className="text-sm font-semibold">
              نص الرمز ({shop.name}، {total} ريال، يضيف {(Math.round(total * shop.extraPct) / 100).toString()} ريال):
            </p>
            <textarea className="block w-full rounded-md border px-3 py-2 text-sm" dir="ltr" rows={4} readOnly value={code} data-testid="output-test-code" />
            <button
              type="button"
              className="min-h-[44px] rounded-md border px-4 py-2 text-base font-bold"
              onClick={() => {
                try {
                  window.sessionStorage.setItem("rp-deals-test-code", code);
                } catch {
                  /* the code can still be pasted by hand */
                }
                window.location.href = "/deals";
              }}
              data-testid="button-test-try"
            >
              جرّب هذا الرمز في «عروضي»
            </button>
            <p className="text-sm">صورة رمز تنصوّر بالكاميرا تحتاج مكتبة لرسم الرموز، وهي ما هي في المشروع بعد. إلى ذاك الوقت: الزر فوق، أو الصق النص في «عندي نص الرمز».</p>
          </div>
        ) : null}
      </div>
    </AdminPage>
  );
}
