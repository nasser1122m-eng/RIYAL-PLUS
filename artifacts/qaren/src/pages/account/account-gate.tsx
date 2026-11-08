// Public account pages: shared page band, plus a sign-in prompt that returns the visitor here.
// The admin shell keeps the redirecting guard in ./guard, so its signed-out screen stays unchanged.
import { type ReactNode } from "react";
import { useAuth } from "@clerk/react";
import { Link, useLocation } from "wouter";
import { PageBand } from "@/components/rp/shell";
import { EmptyState } from "@/components/rp/primitives";
import "@/components/rp/utility.css";

export default function AccountGate({ children, dek }: { children: ReactNode; /** One line under the band title (shown signed in or out). */ dek?: string }) {
  const { isLoaded, isSignedIn } = useAuth();
  const [location] = useLocation();
  const title = ({ "/account": "حسابي", "/account/cards": "بطاقاتي", "/account/offers": "عروض بطاقاتي", "/account/alerts": "التنبيهات", "/account/settings": "الإعدادات", "/account/points": "نقاطي", "/favorites": "المفضلة" } as Record<string, string>)[location] || "حسابي";
  if (!isLoaded)
    return (
      <div className="rp-utility"><PageBand disclosure={false} title={title} dek={dek} crumbs={[{ label: title }]} /><div className="rp-container space-y-4 py-12" role="status" aria-label="جارٍ تحميل الحساب">
        <div className="h-10 w-48 animate-pulse bg-[var(--rp-surface-2)]" />
        <div className="h-56 animate-pulse bg-[var(--rp-surface-2)]" />
      </div></div>
    );
  return <div className="rp-utility"><PageBand disclosure={false} title={title} dek={dek} crumbs={[{ label: title }]} />{isSignedIn ? children : <div className="rp-container py-16"><EmptyState art="saved" title="سجّل دخولك للمتابعة" text="احفظ بطاقاتك ومفضلاتك وتابع العروض والتنبيهات المرتبطة بها." action={<Link className="btn-primary" href={`/sign-in?redirect_url=${encodeURIComponent(location)}`} data-testid="link-account-sign-in">تسجيل الدخول</Link>} /></div>}</div>;
}
