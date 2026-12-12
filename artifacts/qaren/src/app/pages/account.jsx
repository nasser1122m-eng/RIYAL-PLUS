// «حسابي» (12 Dec 2026): the person mark at the top opens this. Signed out, it offers to sign in or to create an
// account, and says the account is a choice. Signed in, it shows his name and e-mail, whether his cards are kept
// with his account, and signing out. His statements and the data on the device are one tap away, signed in or not.
import { useEffect, useState } from "react";
import { Check, ChevronLeft, CreditCard, Landmark, LogIn, LogOut, Mail, Pencil, ShieldCheck, Trash2, UserRound, UserRoundPlus, X } from "lucide-react";
import { Link, createFileRoute } from "@/app/shim/router";
import PageHeader from "@/app/components/PageHeader";
import { SIGN_IN, SIGN_UP, useAccount } from "@/app/lib/account";
import { forgetSync, syncCards } from "@/app/lib/account-sync";
import { GOTO_MINE } from "@/app/pages/cards";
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

  // The name: typed here when the account has none, or changed.
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState("");
  const [nameBusy, setNameBusy] = useState(false);
  const [nameError, setNameError] = useState("");
  const startName = () => {
    setName(account.name || "");
    setNameError("");
    setNaming(true);
  };
  const saveName = async (event) => {
    event.preventDefault();
    const clean = name.trim().replace(/\s+/g, " ");
    if (clean.length < 2) return setNameError("اكتب اسمك.");
    setNameBusy(true);
    try {
      await account.setName(clean);
      setNaming(false);
    } catch {
      setNameError("ما قدرنا نحفظ الاسم الآن. جرّب مرة ثانية.");
    } finally {
      setNameBusy(false);
    }
  };

  const toMyCards = () => {
    try {
      sessionStorage.setItem(GOTO_MINE, "mine");
    } catch {
      // the cards page opens at its top
    }
  };

  // Deleting asks twice: the button, then a clear yes.
  const [asking, setAsking] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const removeAccount = async () => {
    setDeleting(true);
    setDeleteError("");
    try {
      forgetSync();
      await account.deleteAccount();
    } catch (err) {
      setDeleteError(err?.message || "ما قدرنا نحذف الحساب الآن. جرّب مرة ثانية بعد شوي.");
      setDeleting(false);
    }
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
          <h2 className="text-[20px] font-extrabold text-ink">بيانات حسابي</h2>

          <div className="mt-4 space-y-3">
            {/* name */}
            <div className="rounded-[20px] border border-ink/[0.07] bg-white p-4" data-testid="account-name">
              {!naming ? (
                <div className="flex items-center gap-3">
                  <Mark Icon={UserRound} />
                  <div className="min-w-0 flex-1">
                    <p className="text-[12px] font-bold text-ink-soft">الاسم</p>
                    <p className="mt-0.5 truncate text-[15.5px] font-extrabold text-ink">{account.name || "ما أضفت اسمك"}</p>
                  </div>
                  <button type="button" onClick={startName} className="btn-soft focus-ring min-h-[44px] shrink-0 !px-4" data-testid="account-name-edit">
                    <Pencil className="h-4 w-4" /> {account.name ? "عدّل" : "أضف اسمك"}
                  </button>
                </div>
              ) : (
                <form onSubmit={saveName}>
                  <label htmlFor="account-name-input" className="text-[12px] font-bold text-ink-soft">الاسم</label>
                  <input
                    id="account-name-input"
                    autoFocus
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    maxLength={60}
                    autoComplete="name"
                    className="focus-ring mt-1.5 min-h-[48px] w-full rounded-[14px] border border-ink/15 bg-white px-4 text-[15px] font-bold text-ink"
                    data-testid="account-name-input"
                  />
                  {nameError && <p className="mt-2 text-[12.5px] font-bold text-[#B32348]" role="alert">{nameError}</p>}
                  <div className="mt-3 flex gap-2">
                    <button type="submit" disabled={nameBusy} className="btn-coral focus-ring min-h-[44px]" data-testid="account-name-save">
                      <Check className="h-4 w-4" /> {nameBusy ? "نحفظ…" : "احفظ"}
                    </button>
                    <button type="button" onClick={() => setNaming(false)} className="btn-soft focus-ring min-h-[44px]">
                      <X className="h-4 w-4" /> إلغاء
                    </button>
                  </div>
                </form>
              )}
            </div>

            {/* e-mail */}
            <div className="flex items-center gap-3 rounded-[20px] border border-ink/[0.07] bg-white p-4" data-testid="account-email">
              <Mark Icon={Mail} />
              <div className="min-w-0 flex-1">
                <p className="text-[12px] font-bold text-ink-soft">البريد الإلكتروني</p>
                <p className="mt-0.5 truncate text-start text-[15px] font-extrabold text-ink" dir="ltr">{account.email || "—"}</p>
              </div>
            </div>

            {/* his cards: opens the cards page at «بطاقاتك» */}
            <Link to="/cards" onClick={toMyCards} className="focus-ring flex items-center gap-3 rounded-[20px] border border-ink/[0.07] bg-white p-4" data-testid="account-cards">
              <Mark Icon={CreditCard} />
              <div className="min-w-0 flex-1">
                <p className="text-[12px] font-bold text-ink-soft">بطاقاتي</p>
                <p className="mt-0.5 text-[15.5px] font-extrabold text-ink">{cards ? `${cards} ${cards === 1 ? "بطاقة" : cards === 2 ? "بطاقتين" : cards <= 10 ? "بطاقات" : "بطاقة"}` : "ما أضفت بطاقات بعد"}</p>
              </div>
              <ChevronLeft className="h-5 w-5 shrink-0 text-ink-soft" />
            </Link>
          </div>

          {saved && saved !== "none" && (
            <p className="mt-4 text-[12.5px] font-bold leading-[1.8] text-ink-soft" data-testid="account-saved">{SAVED[saved]}</p>
          )}

          <button type="button" onClick={leave} className="btn-soft focus-ring mt-5 min-h-[48px] w-full" data-testid="account-sign-out">
            <LogOut className="h-4 w-4" /> تسجيل الخروج
          </button>

          <div className="mt-6 border-t border-ink/[0.07] pt-5">
            {!asking ? (
              <button type="button" onClick={() => setAsking(true)} className="focus-ring inline-flex min-h-[44px] items-center gap-2 rounded-full px-2 text-[13.5px] font-extrabold text-[#B32348]" data-testid="account-delete">
                <Trash2 className="h-4 w-4" /> حذف الحساب
              </button>
            ) : (
              <div className="rounded-[20px] border-2 border-[#F1C6D0] bg-[#FDF3F5] p-4" role="alertdialog" aria-labelledby="delete-title" data-testid="account-delete-confirm">
                <h3 id="delete-title" className="text-[16px] font-extrabold text-ink">تحذف حسابك نهائياً؟</h3>
                <p className="mt-1.5 text-[13px] leading-[1.9] text-ink">ينحذف حسابك وبطاقاتك المحفوظة فيه، وما يرجع.</p>
                {deleteError && <p className="mt-2 text-[12.5px] font-bold text-[#B32348]" role="alert">{deleteError}</p>}
                <div className="mt-3 flex flex-wrap gap-2">
                  <button type="button" onClick={removeAccount} disabled={deleting} className="focus-ring inline-flex min-h-[46px] items-center gap-2 rounded-full bg-[#B32348] px-5 text-[14px] font-extrabold text-white disabled:opacity-60" data-testid="account-delete-yes">
                    <Trash2 className="h-4 w-4" /> {deleting ? "نحذف…" : "نعم، احذف حسابي"}
                  </button>
                  <button type="button" onClick={() => setAsking(false)} disabled={deleting} className="btn-soft focus-ring min-h-[46px]" data-testid="account-delete-no">
                    إلغاء
                  </button>
                </div>
              </div>
            )}
          </div>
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
          <Link to="~/privacy" className="font-bold text-brand-deep underline underline-offset-4">سياسة الخصوصية</Link>
        </span>
      </p>
    </div>
  );
}

function Mark({ Icon }) {
  return (
    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[14px] bg-brand-soft text-brand-deep">
      <Icon className="h-5 w-5" />
    </span>
  );
}
