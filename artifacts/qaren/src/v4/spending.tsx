import { useState } from "react";
import { Plus } from "lucide-react";
import { usePageMeta } from "@/lib/page-meta";
import { V4App } from "@/v4/chrome";
import { AddSpendSheet } from "@/v4/forms";
import { Board } from "@/v4/insights";
import "@/v4/v4.css";

/**
 * V4 «المصروفات» (6 Dec 2026, the owner: «حلو طبقها و ضيف قسم اضافي خليه ادارة المصروفات»): the managing of his
 * spending, as its own tab beside «لوحتي». It is the board «التحليلات» held (v4/insights.tsx Board): the spend by kind,
 * his budget and each kind's part of it, the running sum, the notes, and every purchase with the engine's word on it.
 * Adding a purchase and setting the budget are windows on this page; on a phone, where the top bar has no room for
 * «أضف مصروف», the page carries the button itself.
 */
export default function V4Spending() {
  usePageMeta({ title: "المصروفات", description: "صرفك حسب البند، وميزانيتك، وكل عملية مع البطاقة الأنسب لها.", noindex: true });
  const [adding, setAdding] = useState(false);
  return (
    <V4App current="spending" title="المصروفات" testId="v4-insights">
      <div className="v4-board" data-testid="v4-spending">
        <div className="v4-only-phone v4-spend-add">
          <button type="button" className="v4-btn v4-btn--block" onClick={() => setAdding(true)} data-testid="v4-button-add-spend-phone"><Plus aria-hidden />أضف مصروف</button>
        </div>
        <Board lead={null} rail={null} />
      </div>
      <AddSpendSheet open={adding} onOpenChange={setAdding} onSaved={() => window.location.reload()} />
    </V4App>
  );
}
