import { useState, type ReactNode } from "react";
import { Heart, Info } from "lucide-react";
import { getBrandLogo } from "./brand-assets";
import { Button } from "./_button";

// Markup copied from qaren/src/components/rp/primitives.tsx.
export function BrandMark({
  name, color, size = 64, src,
}: { name: string; color: string; size?: number; src?: string | null }) {
  const logo = src || getBrandLogo(name);
  const [failedLogo, setFailedLogo] = useState<string>();
  return (
    <div className="flex shrink-0 items-center justify-center rounded-md border bg-white font-bold"
      style={{ width: size, height: size, borderColor: "var(--rp-line)", color, fontSize: Math.round(size * 0.38) }}>
      {logo && failedLogo !== logo ? (
        <img src={logo} alt={`شعار ${name}`} onError={() => setFailedLogo(logo)} className="h-full w-full object-contain p-2" />
      ) : (
        <span className="px-1 text-center text-[10px] font-normal text-[var(--rp-ink-500)]">الشعار غير متاح</span>
      )}
    </div>
  );
}
export function NoticeBox({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "error" }) {
  return (
    <div role={tone === "error" ? "alert" : undefined}
      className={`flex items-start gap-2 border px-4 py-3 text-sm leading-6 text-[var(--rp-ink-700)] ${tone === "error" ? "border-[#F1C2BD] bg-[#FDECEA]" : "border-[var(--rp-line)] bg-[var(--rp-surface-2)]"}`}>
      <Info className={`mt-1 h-4 w-4 shrink-0 ${tone === "error" ? "text-[var(--rp-red-600)]" : "text-[var(--rp-ink-500)]"}`} aria-hidden />
      <div>{children}</div>
    </div>
  );
}
export function EmptyState({ title, text, action }: { title: string; text: string; action?: ReactNode }) {
  return (
    <div className="border border-[var(--rp-line)] p-8 text-center">
      <h3 className="text-xl font-bold">{title}</h3>
      <p className="mt-2 text-[15px] text-[var(--rp-ink-500)]">{text}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

// Signed-out FavoriteButton from qaren/src/components/shared/favorite-button.tsx.
// No Clerk, mutations, account data or persistence. Preserve the button's exact
// source classes, with its sign-in notice represented by local state only.
export function FavoriteButton(_props: { entityType: string; entityId: number }) {
  const [notice, setNotice] = useState(false);
  return <>
    <Button variant="ghost" size="icon" aria-label="إضافة إلى المفضلة"
      className="h-10 w-10 rounded-md hover:bg-[var(--rp-surface-2)]"
      onClick={(event) => { event.preventDefault(); event.stopPropagation(); setNotice(true); }}>
      <Heart className="h-5 w-5 text-[var(--rp-ink-500)]" />
    </Button>
    {notice && <div role="status" className="fixed bottom-5 start-5 z-50 max-w-sm rounded-md border bg-white p-4 shadow-lg">
      <b>تسجيل الدخول مطلوب</b>
      <p>يرجى تسجيل الدخول لحفظ المفضلة.</p>
      <button type="button" className="btn-outline mt-2" onClick={() => setNotice(false)}>إغلاق</button>
    </div>}
  </>;
}
