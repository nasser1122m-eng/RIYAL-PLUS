// «حسابي» (12 Dec 2026): the person mark at the top opens this. Signed out, it offers to sign in or to create an
// account, and says the account is a choice. Signed in, it shows his name and e-mail, whether his cards are kept
// with his account, and signing out. His statements and the data on the device are one tap away, signed in or not.
import { useEffect, useState } from "react";
import { CreditCard, Landmark, LogIn, LogOut, ShieldCheck, UserRoundPlus } from "lucide-react";
import { Link, createFileRoute } from "@/app/shim/router";
import PageHeader from "@/app/components/PageHeader";
import { SIGN_IN, SIGN_UP, useAccount } from "@/app/lib/account";
import { forgetSync, syncCards } from "@/app/lib/account-sync";
import { useAuth } from "@/app/lib/AuthContext";

export const Route = createFileRoute("/_authed/account")({
  ssr: false,
  head: () => ({ meta: [{ title: "حسابي · ريال+" }] }),
  component: AccountPage,
});

const SAVED = {
  saved: "بطاقاتك محفوظة في حسابك.",
  pulled: "جبنا بطاقاتك المحفوظة في حسابك لهذا الجهاز.",
  none: "بطاقاتك في حسابك مطابقة لهذا الجهاز.",
  failed: "ما قدرنا نوصل لحسابك الآن. بطاقاتك باقية في جهازك، ونحاول مرة ثانية لاحقاً.",
};

function AccountPage() {
  const account = useAccount();
  const { user } = useAuth();
  const [saved, setSaved] = useState(null);
  const cards = Array.isArray(user?.card_wallet) ? user.card_wallet.length : 0;

  useEffect(() => {
    if (!account.signedIn) return undefined;
    let alive = true;
    syncCards().then((result) => alive && setSaved(result));
    return () => {
      alive = false;
    };
  }, [account.signedIn, account.userId]);

  const leave = async () => {
    forgetSync();
    await account.signOut();
  };

  return (
    <div className="space-y-5">
      <PageHeader title="حسابي" subtitle="الحساب اختياري: ريال+ يشتغل بدونه. الحساب يحفظ بطاقاتك وترجع لها من أي جهاز." />

      {!account.open && (
        <section className="panel p-6" data-testid="account-closed">
          <h2 className="text-[18px] font-extrabold text-ink">تسجيل الدخول غير متاح على هذا الرابط</h2>
          <p className="mt-2 text-[13px] leading-[1.9] text-ink-soft">تقدر تستخدم ريال+ كامل بدون حساب، وبياناتك تبقى في جهازك.</p>
        </section>
      )}

      {account.open && !account.signedIn && (
        <section className="panel p-6" data-testid="account-signed-out">
          <h2 className="text-[20px] font-extrabold text-ink">سجّل دخولك، أو أنشئ حساب</h2>
          <p className="mt-2 text-[13.5px] leading-[1.9] text-ink-soft">مجاني وياخذ دقيقة. نحفظ فيه بطاقاتك وأفضل البطاقات اللي طلعت لك. كشف حسابك ما ينرفع لنا، سجّلت أو ما سجّلت.</p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link to={`~${SIGN_IN}`} className="btn-coral focus-ring min-h-[48px]" data-testid="account-sign-in">
              <LogIn className="h-4 w-4" /> تسجيل الدخول
            </Link>
            <Link to={`~${SIGN_UP}`} className="btn-dark focus-ring min-h-[48px]" data-testid="account-sign-up">
              <UserRoundPlus className="h-4 w-4" /> إنشاء حساب
            </Link>
          </div>
        </section>
      )}

      {account.open && account.signedIn && (
        <section className="panel p-6" data-testid="account-settings">
          <h2 className="text-[20px] font-extrabold text-ink">إعدادات الحساب</h2>
          <dl className="mt-4 divide-y divide-ink/[0.06] border-y border-ink/[0.06]">
            <Row label="الاسم" value={account.name || "غير مضاف"} />
            <Row label="البريد الإلكتروني" value={account.email || "غير مضاف"} ltr={Boolean(account.email)} />
            <Row label="بطاقاتي" value={cards ? `${cards} ${cards === 1 ? "بطاقة" : "بطاقات"}` : "ما أضفت بطاقات بعد"} />
          </dl>
          {saved && (
            <p className="mt-4 flex items-start gap-2 rounded-[18px] bg-[#F6F1FC] px-4 py-3 text-[12.5px] font-bold leading-[1.8] text-ink-soft" data-testid="account-saved">
              <CreditCard className="mt-0.5 h-4 w-4 shrink-0 text-brand" /> {SAVED[saved]}
            </p>
          )}
          <button type="button" onClick={leave} className="btn-soft focus-ring mt-5 min-h-[48px]" data-testid="account-sign-out">
            <LogOut className="h-4 w-4" /> تسجيل الخروج
          </button>
        </section>
      )}

      <Link to="/accounts" className="panel focus-ring flex items-center gap-4 p-6" data-testid="account-statements">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-[16px] bg-brand-soft text-brand-deep">
          <Landmark className="h-5 w-5" />
        </span>
        <span className="min-w-0">
          <span className="block text-[15px] font-extrabold text-ink">كشوفي وبياناتي</span>
          <span className="mt-1 block text-[12.5px] leading-[1.8] text-ink-soft">الكشوف اللي رفعتها محفوظة في جهازك فقط، وتقدر تمسحها متى ما تبي.</span>
        </span>
      </Link>

      <p className="flex items-start gap-2 px-1 text-[12px] leading-[1.9] text-ink-soft">
        <ShieldCheck className="mt-1 h-3.5 w-3.5 shrink-0" />
        <span>
          <Link to="~/privacy" className="font-bold text-brand-deep underline underline-offset-4">سياسة الخصوصية</Link> تشرح ما نحفظه عنك وكيف تحذفه.
        </span>
      </p>
    </div>
  );
}

function Row({ label, value, ltr = false }) {
  return (
    <div className="flex items-center justify-between gap-4 py-3.5">
      <dt className="text-[12.5px] font-bold text-ink-soft">{label}</dt>
      <dd className="min-w-0 truncate text-[13.5px] font-extrabold text-ink" dir={ltr ? "ltr" : undefined}>{value}</dd>
    </div>
  );
}
