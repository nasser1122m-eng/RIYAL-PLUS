// ريال+: «حسابي» (25 Dec 2026, a team member's request). The third place in the bar under the two sections.
// Not signed in: the two ways in. Signed in: who he is (the three dots lead to «بياناتي»), his plan in one light
// card, then the kinds he spends on as bars, the one nearest its ceiling first, with «أضف خطة» beside the heading.
// The figures are the month's spending he typed or his statement gave (the same the cards adviser reads), so the
// page says «بالشهر» and never counts the days of this month. The plan is kept on his device with the rest.
// «بياناتي» (pages below): his name and an optional mobile number, kept on his device; leaving is at its end.
import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@/app/shim/router";
import { ArrowRight, LogOut, MoreHorizontal, Pencil, Plus, Sparkles, Target, TrendingDown, UserRound } from "lucide-react";
import { toast } from "sonner";
import PageHeader from "@/app/components/PageHeader";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/app/components/ui/dialog";
import { Input } from "@/app/components/ui/input";
import { base44, clearDeviceData, currentUser, onUserChange } from "@/app/api/base44Client";
import { SIGN_IN, SIGN_UP, useAccount } from "@/app/lib/account";
import { RATE_KEYS } from "@/app/lib/card-advisor.server";
import { categoryMeta } from "@/app/lib/categories";
import { money } from "@/app/lib/format";
import { DARK_OFFERED, setTheme, useTheme } from "@/app/lib/theme";
import { cn } from "@/app/lib/utils";
import { CUT_CHOICES, capFromCut, cleanPlans, planRows, planSummary, suggestCut } from "@/lib/plans";
import { cleanSaudiMobile } from "@/lib/phone";

export const ACCOUNT = "/account";
export const DETAILS = "/account/details";
const n = (value) => new Intl.NumberFormat("en-US").format(Math.round(Number(value) || 0));

/** After signing in from here he comes back here. */
const signLink = (to) => `~${to}?redirect_url=${encodeURIComponent(`${window.location.origin}/app${ACCOUNT}`)}`;

const FILL = { ok: "bg-brand", near: "bg-[#D99A1C]", over: "bg-rose", goal: "bg-[#D99A1C]" };
const TAG = { ok: "bg-[#FFF4EC] text-ink-soft", near: "bg-[#FFE9B8] text-[#8A5A00]", over: "bg-rose-soft text-rose", goal: "bg-[#FFE9B8] text-[#8A5A00]" };
const said = (row) => (row.state === "over" ? `فوق السقف بـ ${n(-row.left)}` : row.state === "goal" ? `باقي تقلّل ${n(-row.left)}` : `باقي ${n(row.left)}`);

function useMe() {
  const [user, setUser] = useState(currentUser);
  useEffect(() => onUserChange(() => setUser(currentUser())), []);
  return user;
}

function Guest({ open }) {
  return (
    <section className="panel mx-auto max-w-[440px] px-6 py-9 text-center" data-testid="account-guest">
      <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-brand-soft text-brand-deep">
        <UserRound className="h-8 w-8" strokeWidth={2} />
      </span>
      {open ? (
        <>
          <h2 className="mt-4 text-[20px] font-extrabold text-ink">سجّل دخولك، أو أنشئ حساب</h2>
          <Link to={signLink(SIGN_IN)} className="btn-coral focus-ring mt-6 min-h-[52px] w-full text-[17px]" data-testid="account-sign-in">
            تسجيل الدخول
          </Link>
          <Link to={signLink(SIGN_UP)} className="focus-ring mt-2.5 inline-flex min-h-[52px] w-full items-center justify-center rounded-full bg-[#FFF4EC] text-[17px] font-bold text-ink" data-testid="account-sign-up">
            إنشاء حساب
          </Link>
        </>
      ) : (
        <h2 className="mt-4 text-[17px] font-extrabold text-ink" data-testid="account-closed">التسجيل غير متاح على هذا الرابط</h2>
      )}
    </section>
  );
}

function Who({ account, user }) {
  const shown = String(user.full_name || "").trim() || account.name;
  return (
    <section className="panel flex items-center gap-3 px-4 py-3.5" data-testid="account-who">
      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-brand-soft text-brand-deep">
        <UserRound className="h-6 w-6" strokeWidth={2} />
      </span>
      <div className="min-w-0 flex-1">
        {shown ? <p className="truncate text-[17px] font-extrabold text-ink">{shown}</p> : null}
        {account.email ? <p dir="ltr" className="truncate text-end text-[13px] text-ink-soft">{account.email}</p> : null}
      </div>
      <Link to={DETAILS} aria-label="بياناتي" className="focus-ring grid h-11 w-11 shrink-0 place-items-center rounded-full text-ink" data-testid="account-details">
        <MoreHorizontal className="h-6 w-6" strokeWidth={2.6} />
      </Link>
    </section>
  );
}

/** The plan in one light card. Before the first plan it says what a plan is, in one line, with the way to make one. */
function PlanCard({ summary, rows, onAdd }) {
  if (!summary.planned) {
    return (
      <section className="panel px-5 py-5" data-testid="plan-empty">
        <p className="text-[13px] font-bold text-ink-soft">خطتك</p>
        <p className="mt-1 text-[20px] font-extrabold leading-[1.5] text-ink">حط سقف لفئة، أو هدف تقلّلها.</p>
        <button type="button" onClick={() => onAdd(null)} className="btn-coral focus-ring mt-4 min-h-[46px] px-5" data-testid="plan-first">
          <Plus className="h-4 w-4" strokeWidth={2.6} /> أضف أول خطة
        </button>
      </section>
    );
  }
  const over = summary.left < 0;
  const cuts = rows.filter((row) => row.plan?.kind === "cut");
  return (
    <section className="panel px-5 py-5" data-testid="plan-card">
      <div className="flex items-center justify-between gap-3">
        <p className="text-[13px] font-bold text-ink-soft">خطتك بالشهر</p>
        <span className="rounded-full bg-[#FFF4EC] px-2.5 py-0.5 text-[13px] font-bold text-ink-soft" data-testid="plan-count">
          {summary.planned === 1 ? "فئة وحدة" : summary.planned === 2 ? "فئتين" : `${summary.planned} فئات`}
        </span>
      </div>
      <p className="mt-1.5 flex flex-wrap items-baseline gap-x-2" data-testid="plan-left">
        <b className="num text-[36px] font-black leading-none text-ink">{n(Math.abs(summary.left))}</b>
        {/* Over the plan is mostly goals he has just set: said as what is left to do. Red is kept for a ceiling he broke. */}
        <span className="text-[15px] text-ink-soft">{over ? "ر.س باقي تقلّلها لتوصل خطتك" : "ر.س باقي من خطتك"}</span>
      </p>
      <div className="relative mt-3 h-2.5 overflow-hidden rounded-full bg-[#F6E6DC]" role="img" aria-label={`تصرف ${n(summary.spent)} من ${n(summary.caps)} ريال`}>
        <span className="absolute inset-y-0 start-0 rounded-full bg-brand" style={{ width: `${Math.min(100, (summary.spent / summary.caps) * 100)}%` }} />
      </div>
      <p className="num mt-2 text-[13px] text-ink-soft">
        تصرف {n(summary.spent)} من {n(summary.caps)} ر.س
        {summary.over > 0 ? <b className="text-rose"> · {summary.over === 1 ? "فئة وحدة فوق سقفها" : summary.over === 2 ? "فئتين فوق سقفهم" : `${summary.over} فئات فوق سقفها`}</b> : null}
      </p>
      {cuts.length > 0 && (
        <ul className="mt-3 space-y-1.5" data-testid="plan-goals">
          {cuts.map((row) => (
            <li key={row.key} className="flex items-start gap-1.5 rounded-2xl bg-[#FFF6DC] px-3 py-2.5 text-[13px] leading-[1.7] text-[#8A5A00]">
              <TrendingDown className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                هدفك: {categoryMeta(row.key).label} أقل بـ {row.plan.pct}%، يعني <b className="num text-ink">{n(row.plan.cap)}</b> ر.س.{" "}
                <b className="text-ink">{row.state === "goal" ? `باقي تقلّل ${n(-row.left)}` : "وصلته"}</b>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Rows({ rows, top, onAdd }) {
  const planned = rows.filter((row) => row.plan);
  const rest = rows.filter((row) => !row.plan);
  return (
    <>
      {planned.length > 0 && (
        <ul className="space-y-4" data-testid="rows-planned">
          {planned.map((row) => {
            const meta = categoryMeta(row.key);
            const Icon = meta.Icon;
            return (
              <li key={row.key} data-testid={`row-${row.key}`} data-state={row.state}>
                <div className="flex items-center justify-between gap-2">
                  <b className="flex min-w-0 items-center gap-1.5 text-[15px] text-ink">
                    <Icon className="h-4 w-4 shrink-0 text-ink-faint" /> <span className="truncate">{meta.label}</span>
                  </b>
                  <span className={cn("shrink-0 rounded-full px-2.5 py-0.5 text-[13px] font-bold", TAG[row.state])}>{said(row)}</span>
                </div>
                <div className="relative mt-2 h-3 overflow-hidden rounded-full bg-[#F6E6DC]" role="img" aria-label={`${meta.label}: ${n(row.spent)} من ${n(row.plan.cap)} ريال`}>
                  <span className={cn("absolute inset-y-0 start-0 rounded-full", FILL[row.state])} style={{ width: `${Math.min(100, row.ratio * 100)}%` }} />
                </div>
                <div className="mt-1 flex items-center justify-between gap-2">
                  <p className="num text-[13px] text-ink-soft">
                    {n(row.spent)} من {n(row.plan.cap)} ر.س{row.plan.kind === "cut" ? ` · هدف تقليل ${row.plan.pct}%` : ""}
                  </p>
                  <button type="button" onClick={() => onAdd(row.key)} className="focus-ring inline-flex min-h-[44px] items-center gap-1 rounded-full px-1 text-[13px] font-bold text-brand-deep" data-testid={`edit-${row.key}`}>
                    <Pencil className="h-3.5 w-3.5" /> عدّل
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {rest.length > 0 && (
        <>
          {planned.length > 0 && <p className="eyebrow mt-5 border-t border-ink/[0.06] pt-4">بدون خطة</p>}
          <ul className={cn("space-y-3", planned.length > 0 && "mt-3")} data-testid="rows-rest">
            {rest.map((row) => {
              const meta = categoryMeta(row.key);
              const Icon = meta.Icon;
              return (
                <li key={row.key} data-testid={`row-${row.key}`}>
                  <div className="flex items-center justify-between gap-2">
                    <b className="flex min-w-0 items-center gap-1.5 text-[15px] text-ink">
                      <Icon className="h-4 w-4 shrink-0 text-ink-faint" /> <span className="truncate">{meta.label}</span>
                    </b>
                    <span className="num shrink-0 text-[15px] font-bold text-ink">{money(row.spent)}</span>
                  </div>
                  <div className="mt-1 flex items-center gap-3">
                    <div className="relative h-2 flex-1 overflow-hidden rounded-full bg-[#F6E6DC]" aria-hidden="true">
                      <span className="absolute inset-y-0 start-0 rounded-full bg-[#E0B9A8]" style={{ width: `${top > 0 ? Math.max(3, (row.spent / top) * 100) : 0}%` }} />
                    </div>
                    <button type="button" onClick={() => onAdd(row.key)} className="focus-ring inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-full px-1 text-[13px] font-bold text-brand-deep" data-testid={`plan-${row.key}`}>
                      <Plus className="h-3.5 w-3.5" strokeWidth={2.6} /> حد
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </>
  );
}

/** One plan: the kind of spending, then a ceiling he types or a share to bring it down by. */
function PlanDialog({ at, spend, plans, onClose, onSave, onRemove }) {
  const open = at !== undefined;
  const [key, setKey] = useState(RATE_KEYS[0]);
  const [kind, setKind] = useState("cap");
  const [cap, setCap] = useState("");
  const [pct, setPct] = useState(20);
  const [own, setOwn] = useState("");
  useEffect(() => {
    if (!open) return;
    const first = at ?? RATE_KEYS.find((k) => Number(spend?.[k]) > 0 && !plans[k]) ?? RATE_KEYS[0];
    const had = plans[first];
    setKey(first);
    setKind(had?.kind ?? "cap");
    setCap(had ? String(had.cap) : "");
    setPct(had?.kind === "cut" && CUT_CHOICES.includes(had.pct) ? had.pct : had?.kind === "cut" ? 0 : 20);
    setOwn(had?.kind === "cut" && !CUT_CHOICES.includes(had.pct) ? String(had.pct) : "");
  }, [open, at]);

  const had = plans[key];
  const spent = Math.round(Number(spend?.[key]) || 0);
  // A goal is counted from what he spent when he set it, so opening it again does not move it.
  const base = had?.kind === "cut" && had.base ? had.base : spent;
  const share = pct || Number(own);
  const target = kind === "cut" ? capFromCut(base, share) : null;
  // 25 Dec 2026: asking for a goal, he is given one to take or leave: the kind he spends most on, down by 10%.
  const idea = useMemo(() => suggestCut(spend, plans, RATE_KEYS), [spend, plans]);
  const taken = idea && kind === "cut" && key === idea.key && pct === idea.pct;
  const pick = (next) => {
    setKey(next);
    const then = plans[next];
    setCap(then ? String(then.cap) : "");
    if (then) setKind(then.kind);
  };
  const take = () => {
    setKey(idea.key);
    setPct(idea.pct);
    setOwn("");
  };
  const save = () => {
    if (kind === "cap") {
      const value = Math.round(Number(cap));
      if (!Number.isFinite(value) || value <= 0) return toast.error("اكتب السقف بالريال");
      return onSave(key, { kind: "cap", cap: value });
    }
    if (base <= 0) return toast.error("ما عندنا صرف لهذي الفئة نقلّل منه. حط لها سقف بدلها.");
    if (!target) return toast.error("اختر نسبة التقليل، من 1 إلى 90");
    return onSave(key, { kind: "cut", cap: target, base, pct: Math.round(share) });
  };
  const seg = (on) => cn("focus-ring flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-full text-[15px] font-bold transition-colors", on ? "bg-ink text-white" : "text-ink-soft");
  const chip = (on) => cn("focus-ring min-h-[40px] rounded-full border px-3.5 text-[13px] font-bold transition-colors", on ? "border-brand bg-brand text-on-brand" : "border-ink/[0.1] bg-white text-ink-soft");

  return (
    <Dialog open={open} onOpenChange={(value) => !value && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto rounded-[26px] sm:max-w-[440px]" data-testid="plan-dialog">
        <DialogHeader>
          <DialogTitle className="text-[20px] font-extrabold tracking-tight">{had ? "عدّل الخطة" : "أضف خطة"}</DialogTitle>
          <DialogDescription className="sr-only">سقف لفئة صرف، أو هدف تقليلها</DialogDescription>
        </DialogHeader>

        <div className="flex gap-1 rounded-full bg-[#FFF4EC] p-1" role="group" aria-label="نوع الخطة">
          <button type="button" onClick={() => setKind("cap")} aria-pressed={kind === "cap"} className={seg(kind === "cap")} data-testid="kind-cap">
            <Target className="h-4 w-4" /> سقف لفئة
          </button>
          <button type="button" onClick={() => setKind("cut")} aria-pressed={kind === "cut"} className={seg(kind === "cut")} data-testid="kind-cut">
            <TrendingDown className="h-4 w-4" /> هدف تقليل
          </button>
        </div>

        {kind === "cut" && idea && !had && (
          <div className="rounded-2xl border border-[#FFD98A] bg-[#FFF6DC] px-3.5 py-3" data-testid="plan-idea">
            <p className="flex items-center gap-1.5 text-[13px] font-extrabold text-[#8A5A00]">
              <Sparkles className="h-3.5 w-3.5" /> اقتراح
            </p>
            <p className="num mt-1 text-[15px] leading-[1.8] text-ink">
              قلّل <b>{categoryMeta(idea.key).label}</b> {idea.pct}%: من {n(idea.base)} إلى <b>{n(idea.cap)}</b> ر.س، وتوفّر <b>{n(idea.saving)}</b> ر.س بالشهر.
            </p>
            <p className="mt-0.5 text-[13px] leading-[1.7] text-ink-soft">اخترناها لأنها أكبر فئة صرف عندك بدون خطة.</p>
            {taken ? (
              <p className="mt-2 text-[13px] font-bold text-[#8A5A00]" data-testid="idea-taken">اخترته. اضغط «احفظ الخطة».</p>
            ) : (
              <button type="button" onClick={take} className="focus-ring mt-2 inline-flex min-h-[44px] items-center rounded-full bg-ink px-4 text-[13px] font-bold text-white" data-testid="idea-take">
                اعتمد الاقتراح
              </button>
            )}
          </div>
        )}

        <div>
          <span className="eyebrow">الفئة</span>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {RATE_KEYS.map((k) => (
              <button key={k} type="button" onClick={() => pick(k)} aria-pressed={key === k} className={chip(key === k)} data-testid={`cat-${k}`}>
                {categoryMeta(k).label}
              </button>
            ))}
          </div>
          <p className="num mt-2 text-[13px] text-ink-soft" data-testid="plan-spent">
            {spent > 0 ? `تصرف عليها ${n(spent)} ر.س بالشهر` : "ما كتبت صرف لهذي الفئة"}
          </p>
        </div>

        {kind === "cap" ? (
          <label className="block">
            <span className="eyebrow">السقف بالشهر (ر.س)</span>
            <Input type="number" inputMode="numeric" min="1" step="1" value={cap} onChange={(event) => setCap(event.target.value)} placeholder={spent > 0 ? String(spent) : "مثال: 900"} className="mt-2 h-12 rounded-2xl text-[20px] font-bold" data-testid="plan-cap" />
          </label>
        ) : (
          <div>
            <span className="eyebrow">قلّلها بكم؟</span>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {CUT_CHOICES.map((choice) => (
                <button key={choice} type="button" onClick={() => { setPct(choice); setOwn(""); }} aria-pressed={pct === choice} className={cn(chip(pct === choice), "num")} data-testid={`cut-${choice}`}>
                  {choice}%
                </button>
              ))}
              <Input type="number" inputMode="numeric" min="1" max="90" step="1" value={own} onChange={(event) => { setOwn(event.target.value); setPct(0); }} placeholder="نسبة ثانية" aria-label="نسبة ثانية" className="h-10 w-[112px] rounded-full text-center text-[15px] font-bold" data-testid="cut-own" />
            </div>
            <p className="num mt-2.5 rounded-2xl bg-[#FFF4EC] px-3.5 py-2.5 text-[15px] leading-[1.8] text-ink" data-testid="cut-says">
              {base > 0 && target ? (
                <>
                  من {n(base)} إلى <b>{n(target)}</b> ر.س بالشهر، يعني توفّر <b>{n(base - target)}</b> ر.س.
                </>
              ) : base > 0 ? (
                "اختر نسبة، ونحسب لك الرقم."
              ) : (
                "ما عندنا صرف لهذي الفئة نقلّل منه."
              )}
            </p>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          {had ? (
            <button type="button" onClick={() => onRemove(key)} className="focus-ring min-h-[44px] rounded-full px-1 text-[13px] font-bold text-rose" data-testid="plan-remove">
              احذف الخطة
            </button>
          ) : (
            <span />
          )}
          <button type="button" onClick={save} className="btn-coral focus-ring min-h-[48px] px-7" data-testid="plan-save">
            احفظ الخطة
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Member({ account }) {
  const user = useMe();
  const [at, setAt] = useState(undefined); // undefined: closed · null: a new plan · a key: that kind's plan
  const plans = useMemo(() => cleanPlans(user.spend_plans, RATE_KEYS), [user.spend_plans]);
  const rows = useMemo(() => planRows(user.card_spend, plans, RATE_KEYS), [user.card_spend, plans]);
  const summary = planSummary(rows);
  const top = Math.max(0, ...rows.map((row) => row.spent));

  const keep = async (next, words) => {
    await base44.auth.updateMe({ spend_plans: next });
    setAt(undefined);
    toast.success(words);
  };
  const save = (key, plan) => keep({ ...plans, [key]: plan }, `حفظنا خطة ${categoryMeta(key).label}`);
  const remove = (key) => {
    const next = { ...plans };
    delete next[key];
    return keep(next, `حذفنا خطة ${categoryMeta(key).label}`);
  };

  return (
    <div className="mx-auto max-w-[560px] space-y-4" data-testid="account-member">
      <Who account={account} user={user} />
      {rows.length > 0 && <PlanCard summary={summary} rows={rows} onAdd={setAt} />}
      <section className="panel px-4 py-5 sm:px-5">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-[17px] font-extrabold text-ink">
            فئات صرفك <span className="text-[13px] font-medium text-ink-soft">بالشهر</span>
          </h2>
          {rows.length > 0 && (
            <button type="button" onClick={() => setAt(null)} className="focus-ring inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-full bg-brand px-4 text-[15px] font-bold text-on-brand" data-testid="plan-add">
              <Plus className="h-4 w-4" strokeWidth={2.6} /> أضف خطة
            </button>
          )}
        </div>
        {rows.length > 0 ? (
          <Rows rows={rows} top={top} onAdd={setAt} />
        ) : (
          <p className="py-4 text-center text-[15px] leading-[1.9] text-ink-soft" data-testid="rows-empty">
            ما كتبت صرفك بعد.
          </p>
        )}
        <p className="mt-5 border-t border-ink/[0.06] pt-3 text-[13px] leading-[1.8] text-ink-faint">
          الأرقام هي صرفك الشهري اللي كتبته.{" "}
          <Link to="/cards" className="focus-ring inline-flex min-h-[44px] items-center rounded-full font-bold text-brand-deep underline underline-offset-4" data-testid="edit-spend">
            عدّل صرفك
          </Link>
        </p>
      </section>
      <PlanDialog at={at} spend={user.card_spend} plans={plans} onClose={() => setAt(undefined)} onSave={save} onRemove={remove} />
    </div>
  );
}

/** «بياناتي»: his name and an optional mobile number, kept on his device; the way out is at the end. */
function Details({ account }) {
  const user = useMe();
  const [name, setName] = useState(() => String(user.full_name || "").trim() || account.name || "");
  const [phone, setPhone] = useState(() => String(user.phone || ""));
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(null); // "delete" | "clear"
  const [going, setGoing] = useState(false);
  const removeAccount = async () => {
    setGoing(true);
    try {
      await account.deleteAccount();
    } catch (error) {
      toast.error(error?.message || "ما قدرنا نحذف الحساب الآن. جرّب مرة ثانية بعد شوي.");
      setGoing(false);
      setAsking(null);
    }
  };
  const clear = () => {
    clearDeviceData();
    window.location.reload();
  };
  const save = async (event) => {
    event.preventDefault();
    const clean = name.trim().slice(0, 30);
    if (clean.length < 2) return toast.error("اكتب اسمك");
    const typed = phone.trim();
    const mobile = typed ? cleanSaudiMobile(typed) : "";
    if (typed && !mobile) return toast.error("اكتب رقم جوال سعودي يبدأ بـ 05");
    setBusy(true);
    try {
      await base44.auth.updateMe({ full_name: clean, phone: mobile });
      setPhone(mobile);
      toast.success("حفظنا بياناتك");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="mx-auto max-w-[560px] space-y-4" data-testid="account-details-page">
      <Link to={ACCOUNT} className="focus-ring inline-flex min-h-[44px] items-center gap-1.5 rounded-full text-[15px] font-bold text-ink-soft" data-testid="details-back">
        <ArrowRight className="h-4 w-4" /> حسابي
      </Link>
      <form onSubmit={save} className="panel space-y-4 px-4 py-5 sm:px-5">
        <label className="block">
          <span className="eyebrow">الاسم</span>
          <Input value={name} onChange={(event) => setName(event.target.value)} maxLength={30} autoComplete="given-name" className="mt-2 h-12 rounded-2xl text-[17px] font-bold" data-testid="details-name" />
        </label>
        <div>
          <span className="eyebrow">البريد الإلكتروني</span>
          <p dir="ltr" className="mt-2 truncate rounded-2xl bg-[#FFF4EC] px-3.5 py-3 text-end text-[15px] font-bold text-ink-soft" data-testid="details-email">
            {account.email || "—"}
          </p>
        </div>
        <label className="block">
          <span className="eyebrow">رقم الجوال (اختياري)</span>
          <Input value={phone} onChange={(event) => setPhone(event.target.value)} type="tel" inputMode="tel" dir="ltr" placeholder="05XXXXXXXX" autoComplete="tel" maxLength={20} className="mt-2 h-12 rounded-2xl text-end text-[17px] font-bold" data-testid="details-phone" />
        </label>
        <button type="submit" disabled={busy} className="btn-coral focus-ring min-h-[50px] w-full text-[17px]" data-testid="details-save">
          احفظ
        </button>
      </form>
      <button type="button" onClick={() => account.signOut()} className="focus-ring flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full border border-ink/[0.1] bg-white text-[15px] font-bold text-ink" data-testid="details-sign-out">
        <LogOut className="h-[18px] w-[18px]" /> تسجيل الخروج
      </button>

      {/* 25 Dec 2026: deleting the account and clearing the device moved here from the foot of every page. Each is
          one plain choice; a window of its own asks whether he is sure before anything goes. */}
      <button type="button" onClick={() => setAsking("delete")} className="focus-ring flex min-h-[48px] w-full items-center justify-center rounded-full text-[15px] font-bold text-rose" data-testid="delete-account">
        احذف حسابي
      </button>
      <button type="button" onClick={() => setAsking("clear")} className="focus-ring mx-auto flex min-h-[44px] items-center rounded-full px-2 text-[13px] font-bold text-ink-faint underline underline-offset-4" data-testid="clear-data">
        امسح بياناتي من هذا الجهاز
      </button>

      <Dialog open={asking !== null} onOpenChange={(value) => !value && !going && setAsking(null)}>
        <DialogContent className="rounded-[26px] text-center sm:max-w-[400px]" data-testid={asking === "clear" ? "clear-data-ask" : "delete-account-ask"}>
          <DialogHeader>
            <DialogTitle className="text-center text-[20px] font-extrabold tracking-tight">{asking === "clear" ? "متأكد تبي تمسح بياناتك؟" : "متأكد تبي تحذف حسابك؟"}</DialogTitle>
            <DialogDescription className="text-center text-[15px] leading-[1.9] text-ink-soft">
              {asking === "clear" ? "ينمسح صرفك وبطاقاتك والتزاماتك وخطتك من هذا الجهاز. حسابك يبقى." : "ينحذف حسابك نهائياً، وتنمسح أرقامك من هذا الجهاز. ما يرجع."}
            </DialogDescription>
          </DialogHeader>
          <div className="mt-1 flex flex-col gap-2">
            <button type="button" onClick={asking === "clear" ? clear : removeAccount} disabled={going} className="focus-ring min-h-[50px] rounded-full bg-rose text-[15px] font-bold text-white disabled:opacity-60" data-testid={asking === "clear" ? "clear-data-yes" : "delete-account-yes"}>
              {asking === "clear" ? "نعم، امسحها" : going ? "نحذف…" : "نعم، احذف حسابي"}
            </button>
            <button type="button" onClick={() => setAsking(null)} disabled={going} className="focus-ring min-h-[50px] rounded-full bg-[#FFF4EC] text-[15px] font-bold text-ink" data-testid="ask-cancel">
              تراجع
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/**
 * «المظهر» (1 Jan 2027, the owner: «Make Dark Mode the default and retain Light Mode as an optional setting»).
 * «الرئيسية» opens dark unless he chooses the light look here (not offered today: lib/theme.js, DARK_OFFERED). The choice is the device's, so a guest has
 * it as a member does (lib/theme.js).
 */
function Look() {
  const theme = useTheme();
  const choices = [
    { id: "dark", label: "داكن" },
    { id: "light", label: "فاتح" },
  ];
  return (
    <section className="panel mx-auto mt-4 flex max-w-[560px] items-center justify-between gap-3 px-5 py-4" data-testid="look-setting" data-theme={theme}>
      <div className="min-w-0">
        <h2 className="text-[15px] font-extrabold text-ink">المظهر</h2>
        <p className="text-[13px] leading-[1.8] text-ink-soft">لون «الرئيسية» على هذا الجهاز.</p>
      </div>
      <div className="grid shrink-0 grid-cols-2 gap-1 rounded-full bg-[#FFF4EC] p-1" role="group" aria-label="المظهر">
        {choices.map((one) => (
          <button key={one.id} type="button" aria-pressed={theme === one.id} onClick={() => setTheme(one.id)} className={cn("focus-ring min-h-[44px] rounded-full px-4 text-[13px] font-bold transition-colors", theme === one.id ? "bg-ink text-white" : "text-ink-soft")} data-testid={`look-${one.id}`}>
            {one.label}
          </button>
        ))}
      </div>
    </section>
  );
}

function Gate({ title, look = false, children }) {
  const account = useAccount();
  return (
    <>
      <PageHeader title={title} />
      {!account.loaded ? (
        <p className="py-10 text-center text-[15px] font-bold text-ink-soft" role="status">نتأكد من حسابك…</p>
      ) : account.signedIn ? (
        children(account)
      ) : (
        <Guest open={account.open} />
      )}
      {/* Offered once every page is drawn for the dark look (lib/theme.js). */}
      {look && DARK_OFFERED && <Look />}
    </>
  );
}

const AccountPage = () => <Gate title="حسابي" look>{(account) => <Member account={account} />}</Gate>;
const DetailsPage = () => <Gate title="بياناتي">{(account) => <Details account={account} />}</Gate>;

export const Route = createFileRoute("/_authed/account")({
  ssr: false,
  head: () => ({ meta: [{ title: "حسابي · ريال+" }] }),
  component: AccountPage,
});

export const DetailsRoute = createFileRoute("/_authed/account/details")({
  ssr: false,
  head: () => ({ meta: [{ title: "بياناتي · ريال+" }] }),
  component: DetailsPage,
});
