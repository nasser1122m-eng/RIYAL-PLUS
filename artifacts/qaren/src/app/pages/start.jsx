// The start journey (23 Dec 2026, the owner's order): his name; what he spends a month, typed or read from a
// statement on his device; the cards he holds; his commitments and subscriptions; then one figure, what he can
// save a year from both, with one saving named for free and the rest behind «افتح نتيجتي بـ 15 ريال», and
// under that button the golden guarantee in the owner's words: «إذا ما وفّرنا عليك، ترجع لك فلوسك».
// The payment is not open: the button counts the press (no name, no figure), says so plainly, and opens the
// result. Someone whose saving is small is asked no price and shown no guarantee: his details simply open. Everything he answers is kept on his device, where the two sections of the app read it.
// Drawn on the front page's dark stage, one narrow column, one step a screen.
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation } from "wouter";
import { AppWindow, ArrowLeft, ArrowRight, Check, Cloud, Dumbbell, FileUp, Gamepad2, Home, Loader2, Lock, MoreHorizontal, Music, Salad, Search, ShieldCheck, Smartphone, Sparkles, Truck, Tv, Wifi, X } from "lucide-react";
import Count from "@/app/components/Count";
import Logo from "@/app/components/Logo";
import SubscriptionAddDialog from "@/app/components/subscriptions/SubscriptionAddDialog";
import EmailSubscriptionImport from "@/app/components/subscriptions/EmailSubscriptionImport";
import { base44, currentUser } from "@/app/api/base44Client";
import { SIGN_IN, SIGN_UP, useAccount } from "@/app/lib/account";
import { entryState, pushMark } from "@/app/lib/back";
import { RATE_KEYS } from "@/app/lib/card-advisor.server";
import { loadCardCatalog } from "@/app/lib/card-products.server";
import { getCardsPage } from "@/app/lib/cards-page-fns";
import { categoryMeta } from "@/app/lib/categories";
import { fmtDate, money } from "@/app/lib/format";
import { estimatedRenewal, nextPayDate, todayIso } from "@/lib/pay-days";
import { PRICE, STEPS, count, journeyOf, monthlyFromStatement, totalsOf } from "@/app/lib/journey";
import { COMMITMENT_KINDS, readStatementFile } from "@/app/lib/our-engine";
import { suggestSavings } from "@/app/lib/savings-fns";
import { cyclePer } from "@/lib/cycle";

function ImportedRenewal({ sub }) {
  if (typeof sub.renewalEstimated !== "boolean") return null;
  const next = nextPayDate(sub, todayIso());
  if (!next) return null;
  return <p className="text-[13px] text-white/75">
    {estimatedRenewal(sub, next) ? "التجديد المتوقع" : "التجديد حسب البريد"} · <time dateTime={next}>{fmtDate(next, { year: "numeric" })}</time>
  </p>;
}

const STAGE = "#1E161C";
const itemsOf = (page) => (Array.isArray(page) ? page : page?.items ?? []);
const n = (value) => Math.round(Number(value) || 0).toLocaleString("en-US");

const focus = "focus-ring-light"; // plain CSS in index.css: the Tailwind form of it never showed a ring
const glass = "rounded-[22px] border border-white/10 bg-white/[0.06]";
const warm = "bg-gradient-to-l from-[#FF8A6B] to-[#FFD98A] bg-clip-text text-transparent";
const primary = `btn-coral ${focus} min-h-[58px] w-full text-[17px] shadow-[0_18px_50px_rgba(243,107,79,0.45)] disabled:opacity-35 disabled:shadow-none`;
const quiet = `${focus} min-h-[48px] w-full rounded-full text-[15px] font-bold text-white/60 underline underline-offset-4`;
const KIND_ICON = { mobile: Smartphone, internet: Wifi, gym: Dumbbell, video: Tv, music: Music, delivery: Truck, meals: Salad, help: Home, cloud: Cloud, games: Gamepad2, apps: AppWindow, other: MoreHorizontal };

const Head = ({ title, children }) => (
  <>
    <h1 className="text-[32px] font-bold leading-[1.25]">{title}</h1>
    {children ? <p className="mt-2 text-[17px] leading-[1.85] text-white/60">{children}</p> : null}
  </>
);

/** The bottom of a step: the way on, and a quieter way beside it. */
const Foot = ({ children }) => <div className="mt-auto space-y-1 pt-8">{children}</div>;

function NameStep({ value, onNext }) {
  const account = useAccount();
  const [name, setName] = useState(value);
  const clean = name.trim().slice(0, 30);
  return (
    <form
      className="flex flex-1 flex-col"
      onSubmit={(event) => {
        event.preventDefault();
        if (clean.length >= 2) onNext(clean);
      }}
    >
      <Head title="أول شي، وش اسمك؟">عشان نخاطبك فيه. ما يطلع من جهازك.</Head>
      <input
        value={name}
        onChange={(event) => setName(event.target.value)}
        placeholder="اسمك الأول"
        autoComplete="given-name"
        enterKeyHint="next"
        maxLength={30}
        aria-label="اسمك الأول"
        className={`${glass} mt-7 h-[64px] w-full px-5 text-[24px] font-bold text-[#FFF4EC] focus-ring-light placeholder:font-normal placeholder:text-white/30 focus:border-[#FF9D85]`}
        data-testid="name"
      />
      <Foot>
        <button type="submit" disabled={clean.length < 2} className={primary} data-testid="next">
          التالي <ArrowLeft className="h-[18px] w-[18px]" />
        </button>
        <button type="button" onClick={() => onNext("")} className={quiet} data-testid="skip-name">
          كمّل بدون اسم
        </button>
        {/* 24 Dec 2026: a guest starts afresh each time; one who registered finds his figures by signing in. */}
        {/* 29 Dec 2026: and only once the sign-in service has answered (see `loaded` in lib/account.jsx). */}
        {account.open && account.loaded && !account.signedIn && (
          <Link href={`~${SIGN_IN}`} className={`${quiet} inline-flex items-center justify-center`} data-testid="journey-sign-in">
            سجّلت قبل من هذا الجهاز؟ ادخل وترجع أرقامك
          </Link>
        )}
      </Foot>
    </form>
  );
}

function SpendStep({ name, initial, onNext }) {
  const [values, setValues] = useState(() => Object.fromEntries(RATE_KEYS.map((key) => [key, Number(initial?.[key]) > 0 ? String(Math.round(Number(initial[key]))) : ""])));
  const [reading, setReading] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const file = useRef(null);
  const total = RATE_KEYS.reduce((sum, key) => sum + Number(values[key] || 0), 0);

  const pick = async (event) => {
    const picked = event.target.files?.[0];
    event.target.value = "";
    if (!picked) return;
    const kind = (picked.name.split(".").pop() || "").toLowerCase().slice(0, 5);
    setError("");
    setNote("");
    setReading(true);
    try {
      const read = await readStatementFile(picked);
      const got = monthlyFromStatement(read);
      if (!got) {
        setError("ما لقينا عمليات شراء في هذا الملف. تأكد إنه كشف الحساب نفسه من تطبيق البنك.");
        count("statement_failed", { kind, why: "no_rows" });
        return;
      }
      setValues(Object.fromEntries(RATE_KEYS.map((key) => [key, got.monthly[key] > 0 ? String(got.monthly[key]) : ""])));
      const off = read.proof && read.proof.checked >= 3 && read.proof.ok / read.proof.checked < 0.8;
      setNote(`قرينا ${n(got.count)} عملية شراء في ${n(got.days)} يوم، وعبّينا البنود بمعدّل الشهر. عدّل اللي تبي.${off ? " تنبيه: القراءة ما طابقت رصيد الكشف، فراجع الأرقام." : ""}`);
      count("statement_ok", { kind });
    } catch (err) {
      setError(err?.message || "ما قدرنا نقرأ الملف. جرّب مرة ثانية، أو اكتب الأرقام بيدك.");
      count("statement_failed", { kind, why: "unread" });
    } finally {
      setReading(false);
    }
  };

  return (
    <>
      <Head title={name ? `${name}، كم تصرف بالشهر؟` : "كم تصرف بالشهر؟"}>رقم تقريبي لكل بند بالريال. اترك اللي ما تصرف عليه فاضي.</Head>

      <div className="mt-6 grid grid-cols-2 gap-2.5">
        {RATE_KEYS.map((key) => {
          const meta = categoryMeta(key);
          const Icon = meta.Icon;
          return (
            <label key={key} className={`${glass} block px-3.5 py-2.5 focus-within:border-[#FF9D85] focus-within:ring-2 focus-within:ring-[#FFD98A]/70`}>
              <span className="flex items-center gap-1.5 text-[13px] font-bold text-white/60">
                <Icon className="h-3.5 w-3.5 text-[#FFD98A]" /> {meta.label}
              </span>
              <input
                inputMode="numeric"
                placeholder="0"
                value={values[key]}
                onChange={(event) => setValues((now) => ({ ...now, [key]: event.target.value.replace(/[^\d]/g, "").slice(0, 6) }))}
                className="num mt-1 h-9 w-full bg-transparent text-[20px] font-bold text-[#FFF4EC] outline-none placeholder:text-white/25"
                data-testid={`spend-${key}`}
              />
            </label>
          );
        })}
      </div>
      <p className="mt-3 text-[15px] font-bold text-white/60">
        المجموع: <span className="num text-[#FFF4EC]" data-testid="spend-total">{n(total)}</span> ريال بالشهر
      </p>

      <div className="mt-5 rounded-[22px] border border-dashed border-white/20 p-4">
        <button type="button" onClick={() => file.current?.click()} disabled={reading} className={`${focus} flex w-full items-center gap-3 rounded-[16px] text-start`} data-testid="read-statement">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white/10 text-[#FFD98A]">
            {reading ? <Loader2 className="h-5 w-5 animate-spin" /> : <FileUp className="h-5 w-5" />}
          </span>
          <span className="min-w-0">
            <span className="block text-[15px] font-bold">{reading ? "نقرأ كشفك…" : "أو اقرأ كشف حسابي"}</span>
            <span className="mt-0.5 block text-[13px] leading-[1.7] text-white/50">ينقرأ في جهازك وما يطلع منه شي. PDF أو Excel أو CSV من تطبيق بنكك.</span>
          </span>
        </button>
        <input ref={file} type="file" hidden accept=".pdf,.xlsx,.csv,application/pdf,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={pick} data-testid="statement-file" />
        {note ? <p className="mt-3 flex items-start gap-2 text-[13px] leading-[1.8] text-[#FFD98A]" data-testid="statement-note"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" /> {note}</p> : null}
        {error ? <p role="alert" className="mt-3 text-[13px] leading-[1.8] text-[#FF9D85]" data-testid="statement-error">{error}</p> : null}
      </div>

      <Foot>
        <button type="button" disabled={total <= 0} onClick={() => onNext(Object.fromEntries(RATE_KEYS.map((key) => [key, Number(values[key] || 0)])))} className={primary} data-testid="next">
          التالي <ArrowLeft className="h-[18px] w-[18px]" />
        </button>
      </Foot>
    </>
  );
}

function CardsStep({ initial, onNext }) {
  const [catalog, setCatalog] = useState(null);
  const [picked, setPicked] = useState(Array.isArray(initial) ? initial : []);
  const [query, setQuery] = useState("");
  useEffect(() => {
    loadCardCatalog(base44)
      .then((list) => setCatalog(list.filter((card) => card.slug)))
      .catch(() => setCatalog([]));
  }, []);

  const rows = useMemo(() => {
    const needle = query.trim();
    const list = (catalog ?? []).filter((card) => !needle || `${card.name} ${card.issuer}`.includes(needle));
    // What he picked stays at the top, so it is seen without a search.
    return [...list.filter((card) => picked.includes(card.slug)), ...list.filter((card) => !picked.includes(card.slug))].slice(0, 40);
  }, [catalog, query, picked]);
  const toggle = (slug) => setPicked((now) => (now.includes(slug) ? now.filter((value) => value !== slug) : [...now, slug]));

  return (
    <>
      <Head title="وش البطاقات اللي معك؟">اختر كل بطاقة ائتمانية عندك، ونحسب الفرق عنها. ما نطلب رقم البطاقة.</Head>

      <div className="relative mt-6">
        <Search className="pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 text-white/40" />
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="اكتب اسم بنكك أو بطاقتك"
          aria-label="ابحث عن بطاقتك"
          className={`${glass} h-[52px] w-full pl-4 pr-11 text-[17px] font-bold text-[#FFF4EC] focus-ring-light placeholder:font-normal placeholder:text-white/35 focus:border-[#FF9D85]`}
          data-testid="wallet-search"
        />
      </div>

      <div className={`${glass} mt-3 max-h-[46svh] divide-y divide-white/[0.07] overflow-y-auto px-4`}>
        {catalog === null && <p className="py-8 text-center text-[15px] text-white/50">نجهّز قائمة البطاقات…</p>}
        {rows.map((card) => {
          const active = picked.includes(card.slug);
          return (
            <button key={card.slug} type="button" onClick={() => toggle(card.slug)} aria-pressed={active} className={`${focus} flex min-h-[58px] w-full items-center gap-3 rounded-[12px] py-2.5 text-start`} data-testid="wallet-row">
              <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full border transition-colors ${active ? "border-brand bg-brand text-on-brand" : "border-white/25 text-transparent"}`}>
                <Check className="h-3.5 w-3.5" />
              </span>
              {card.image_url ? (
                <img src={card.image_url} alt="" loading="lazy" className="h-[34px] w-[54px] shrink-0 rounded-[5px] object-cover" />
              ) : (
                <span aria-hidden="true" className="h-[34px] w-[54px] shrink-0 rounded-[5px]" style={{ background: `linear-gradient(135deg, ${card.color} 0%, ${card.color}b3 100%)` }} />
              )}
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-bold">{card.name}</span>
                <span className="block truncate text-[13px] text-white/50">
                  {card.issuer} · {card.miles_program ? "أميال" : card.points_program ? "نقاط" : "كاش باك"}
                </span>
              </span>
            </button>
          );
        })}
        {catalog !== null && rows.length === 0 && <p className="py-8 text-center text-[15px] text-white/50">{catalog.length ? "ما لقينا بطاقة بهذا الاسم." : "ما قدرنا نجيب قائمة البطاقات الحين. كمّل، وأضفها بعدين."}</p>}
      </div>

      <Foot>
        <button type="button" disabled={picked.length === 0} onClick={() => onNext(picked)} className={primary} data-testid="next">
          التالي{picked.length ? ` · ${picked.length} ${picked.length === 1 ? "بطاقة" : "بطاقات"}` : ""} <ArrowLeft className="h-[18px] w-[18px]" />
        </button>
        <button type="button" onClick={() => onNext([])} className={quiet} data-testid="no-cards">
          ما عندي بطاقة ائتمانية
        </button>
      </Foot>
    </>
  );
}

function SubsStep({ onNext }) {
  const [subs, setSubs] = useState([]);
  const [adding, setAdding] = useState(null);
  const load = async () => {
    try {
      setSubs(itemsOf(await base44.entities.Subscription.list({ sort: "-created_date", limit: 100 })).filter((sub) => sub.status === "active" || sub.status === "snoozed"));
    } catch {
      setSubs([]);
    }
  };
  useEffect(() => {
    load();
  }, []);
  const remove = async (sub) => {
    await base44.entities.Alternative.deleteMany({ subscription_id: sub.id }).catch(() => {});
    await base44.entities.Subscription.delete(sub.id).catch(() => {});
    load();
  };

  return (
    <>
      <Head title="وش تدفع كل شهر؟">اختر التزاماتك واشتراكاتك وباقة كل واحد، ونشوف لك أرخص.</Head>
      <EmailSubscriptionImport dark onSaved={load} />

      <div className="mt-6 grid grid-cols-3 gap-2">
        {COMMITMENT_KINDS.map((kind) => {
          const Icon = KIND_ICON[kind.id];
          const have = subs.filter((sub) => sub.picked_kind === kind.id).length;
          return (
            <button key={kind.id} type="button" onClick={() => setAdding(kind)} className={`${glass} ${focus} relative flex min-h-[86px] flex-col items-center justify-center gap-2 px-1.5 py-3 text-center ${have ? "border-[#FF9D85]/60 bg-[#F36B4F]/15" : ""}`} data-testid={`kind-${kind.id}`}>
              <Icon className="h-[22px] w-[22px] text-[#FFD98A]" strokeWidth={2} />
              <span className="text-[13px] font-bold leading-[1.4]">{kind.label}</span>
              {have > 0 && <span className="num absolute end-2 top-2 grid h-5 min-w-5 place-items-center rounded-full bg-brand px-1 text-[13px] font-bold text-on-brand">{have}</span>}
            </button>
          );
        })}
      </div>

      {subs.length > 0 && (
        <ul className={`${glass} mt-4 divide-y divide-white/[0.07] px-4`} data-testid="picked-subs">
          {subs.map((sub) => (
            <li key={sub.id} className="flex items-center gap-3 py-3">
              <div className="min-w-0 flex-1">
                <p className="truncate text-[15px] font-bold">{sub.name}</p>
                <p className="num text-[13px] text-white/75">
                  {sub.amountEstimated && "مبلغ تقديري · "}
                  {sub.originalUsd > 0 && <><bdi dir="ltr">{sub.originalUsd.toFixed(2)} USD</bdi> ≈ </>}
                  {money(sub.amount, { decimals: 2 })} {cyclePer(sub)}
                </p>
                <ImportedRenewal sub={sub} />
              </div>
              <button type="button" onClick={() => remove(sub)} aria-label={`احذف ${sub.name}`} className={`${focus} grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white/10 text-white/70`}>
                <X className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      )}

      <Foot>
        <button type="button" onClick={() => onNext()} className={primary} data-testid="next">
          {subs.length ? "احسب توفيري" : "ما عندي التزامات، احسب"} <ArrowLeft className="h-[18px] w-[18px]" />
        </button>
      </Foot>

      <SubscriptionAddDialog kind={adding} onClose={() => setAdding(null)} onSaved={load} />
    </>
  );
}

/** A figure that counts up once when it appears. */
// 29 Dec 2026: the figure is drawn by Count, which holds it between its two ends. This one counted by its own
// clock and showed «-905» for a frame on the live site before 3,684.
function Rise({ to }) {
  return <Count to={to} from={0} ms={1600} format={n} />;
}

function TotalStep({ name, onOpen, onKeep, onFree }) {
  const account = useAccount();
  // 24 Dec 2026, the owner: registering is offered after the result, as a choice. A guest's result lasts for the
  // visit; this is the way to keep it on his device.
  // 29 Dec 2026: only once the sign-in service has answered. A member whose service was slow to answer was offered
  // «سجّل» here, pressed it, and was sent back to his result (the owner, on the live site).
  const keep = account.open && account.loaded && !account.signedIn && (
    <button type="button" onClick={onKeep} className={quiet} data-testid="keep-result">
      أو سجّل واحفظ نتيجتك في جهازك
    </button>
  );
  const [totals, setTotals] = useState(null);
  const [failed, setFailed] = useState(false);
  const [pressed, setPressed] = useState(false);
  const [round, setRound] = useState(0);

  useEffect(() => {
    let alive = true;
    setFailed(false);
    setTotals(null);
    (async () => {
      try {
        // The cheaper plans are looked up from the prices on the device, then both halves are read together.
        await suggestSavings().catch(() => {});
        const [page, subs, alternatives] = await Promise.all([getCardsPage(), base44.entities.Subscription.list({ limit: 100 }), base44.entities.Alternative.list({ limit: 300 })]);
        if (!alive) return;
        const got = totalsOf(page, itemsOf(subs), itemsOf(alternatives));
        setTotals(got);
        if (got.offer) count("plus_offer_seen");
      } catch {
        if (alive) setFailed(true);
      }
    })();
    return () => {
      alive = false;
    };
  }, [round]);

  if (failed) {
    return (
      <>
        <Head title="ما قدرنا نحسب الحين">تأكد من اتصالك بالإنترنت وجرّب مرة ثانية. اللي كتبته محفوظ في جهازك.</Head>
        <Foot>
          <button type="button" onClick={() => setRound((value) => value + 1)} className={primary} data-testid="retry">
            جرّب مرة ثانية
          </button>
        </Foot>
      </>
    );
  }
  if (!totals) {
    return (
      <div className="grid flex-1 place-items-center">
        <p className="flex items-center gap-2.5 text-[17px] font-bold text-white/60">
          <Loader2 className="h-5 w-5 animate-spin text-[#FFD98A]" /> نحسب كم تقدر توفّر…
        </p>
      </div>
    );
  }

  // 29 Dec 2026, the owner: the big figure counted only what costs him nothing of what he has; what asks him to
  // accept a difference was said under it. 2 Jan 2027, the owner, on a page that read 0 over thousands of savings:
  // the figure is everything he can save (lib/journey.js, wholeYear), worded «لغاية», and the line under it says
  // how much of it asks nothing of him.
  const onlyMore = totals.year <= 0 && totals.moreYear > 0;
  const big = totals.wholeYear;
  if (big <= 0) {
    return (
      <>
        <Head title={name ? `${name}، ما لقينا لك توفير على أرقامك` : "ما لقينا لك توفير على أرقامك"}>
          بطاقاتك والتزاماتك الحالية مناسبة لصرفك، أو ما عندنا لها سعر أرخص منشور. وهذا خبر زين.
        </Head>
        <Foot>
          <button type="button" onClick={onOpen} className={primary} data-testid="open-result">
            ورّني التفاصيل <ArrowLeft className="h-[18px] w-[18px]" />
          </button>
          {keep}
        </Foot>
      </>
    );
  }

  const inside = [totals.cardsYear > 0 && "أي بطاقات تاخذ، ووين تدفع بكل وحدة", (totals.subsYear > 0 || totals.moreYear > 0) && "الباقة الأرخص لكل التزام، وكيف تبدّل لها"].filter(Boolean);

  return (
    <>
      <div className="relative text-center" data-testid="total">
        <i className="cine-breathe pointer-events-none absolute left-1/2 top-[84px] h-[300px] w-[300px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgba(243,107,79,0.5),transparent_66%)] blur-[30px]" aria-hidden />
        <p className="relative text-[17px] font-bold text-white/70">{onlyMore ? (name ? `${name}، لو قبلت بدائل فيها فرق توفّر لغاية` : "لو قبلت بدائل فيها فرق توفّر لغاية") : name ? `${name}، تقدر توفّر لغاية` : "تقدر توفّر لغاية"}</p>
        <p className={`num relative mt-1 text-[82px] font-bold leading-[1.05] ${warm}`} data-testid="total-year" data-value={big} data-sure={totals.year} data-more={totals.moreYear}>
          <Rise to={big} />
        </p>
        <p className="relative text-[20px] font-bold">ريال بالسنة</p>
        <p className="relative mt-1.5 text-[15px] text-white/55">
          يعني <span className="num font-bold text-white/80">{n(Math.floor(big / 12))}</span> ريال بالشهر{onlyMore ? "، والفرق مكتوب عند كل بديل." : totals.moreYear > 0 ? "." : "، وما يتغير عليك شي مهم."}
        </p>
        {!onlyMore && totals.moreYear > 0 && (
          <p className="relative mt-1.5 text-[15px] text-white/55" data-testid="total-sure" data-value={totals.year}>
            منها <span className="num font-bold text-white/80">{n(totals.year)}</span> ريال بدون ما يتغير عليك شي، والباقي ببدائل فيها فرق.
          </p>
        )}
      </div>

      <div className="mt-6 grid grid-cols-2 gap-2.5 text-center">
        <div className={`${glass} px-3 py-3.5`} data-testid="from-cards">
          <p className="text-[13px] font-bold text-white/55">من البطاقات</p>
          <p className="num mt-1 text-[24px] font-bold" data-value={totals.cardsYear}>{n(totals.cardsYear)}</p>
        </div>
        <div className={`${glass} px-3 py-3.5`} data-testid="from-subs">
          <p className="text-[13px] font-bold text-white/55">من الالتزامات</p>
          <p className="num mt-1 text-[24px] font-bold" data-value={totals.subsWhole}>{n(totals.subsWhole)}</p>
        </div>
      </div>

      {totals.lead && (
        <p className={`${glass} mt-2.5 flex items-start gap-2.5 px-4 py-3.5 text-[15px] leading-[1.8]`} data-testid="lead">
          <Sparkles className="mt-1 h-4 w-4 shrink-0 text-[#FFD98A]" />
          <span>
            <b>أكبر توفير عندك:</b> {totals.lead.kind === "cards" ? (totals.cardsCount > 1 ? "من بطاقات تناسب صرفك أكثر" : "من بطاقة تناسب صرفك أكثر") : totals.lead.name}، <span className="num font-bold text-[#FFD98A]">{n(totals.lead.year)}</span> ريال بالسنة.
          </span>
        </p>
      )}

      <ul className="mt-2.5 space-y-2" aria-label="اللي في نتيجتك">
        {inside.map((line) => (
          <li key={line} className={`${glass} flex items-center gap-3 px-4 py-3.5`}>
            {totals.offer ? <Lock className="h-4 w-4 shrink-0 text-white/45" /> : <Check className="h-4 w-4 shrink-0 text-[#FFD98A]" />}
            <span className="text-[15px] font-bold text-white/75">{line}</span>
          </li>
        ))}
      </ul>

      {totals.ownUncounted && <p className="mt-3 text-[13px] leading-[1.8] text-white/45">بطاقاتك نقاط أو أميال والبنك ما ينشر قيمتها بالريال، فحسبنا الفرق كأنها ما ترجّع ريالات.</p>}

      <Foot>
        {!totals.offer ? (
          <>
            <button type="button" onClick={onOpen} className={primary} data-testid="open-result">
              ورّني التفاصيل <ArrowLeft className="h-[18px] w-[18px]" />
            </button>
            {keep}
            <p className="pt-2.5 text-center text-[13px] leading-[1.8] text-white/40">تقدير من الأرقام اللي كتبتها. العائد والسعر الفعلي حسب شروط البنوك والشركات.</p>
          </>
        ) : pressed ? (
          <div className={`${glass} p-5 text-center`} data-testid="not-open-yet">
            <p className="text-[20px] font-bold">الدفع ما فتح بعد</p>
            <p className="mt-2 text-[15px] leading-[1.85] text-white/65">لأنك من أوائل اللي جرّبوا ريال+، نتيجتك مفتوحة لك بدون مقابل. ما أخذنا منك أي مبلغ ولا بيانات دفع.</p>
            <button type="button" onClick={onOpen} className={`${primary} mt-4`} data-testid="open-result">
              ورّني نتيجتي <ArrowLeft className="h-[18px] w-[18px]" />
            </button>
            {keep}
          </div>
        ) : (
          <>
            <button
              type="button"
              onClick={() => {
                count("plus_offer_tap");
                setPressed(true);
              }}
              className={primary}
              data-testid="pay"
            >
              افتح نتيجتي بـ {PRICE} ريال <ArrowLeft className="h-[18px] w-[18px]" />
            </button>
            {/* the owner's words, under the payment (30 Nov 2026, and again 23 Dec 2026) */}
            <p className="!mt-3 flex items-center justify-center gap-2.5 rounded-[20px] border border-[#FFD98A]/40 bg-[#FFD98A]/[0.09] px-4 py-3.5 text-[15px] leading-[1.7]" data-testid="guarantee">
              <ShieldCheck className="h-[22px] w-[22px] shrink-0 text-[#FFD98A]" />
              <span>
                <b className="text-[#FFD98A]">ضمان ذهبي:</b> إذا ما وفّرنا عليك، ترجع لك فلوسك.
              </span>
            </p>
            {/* 1 Jan 2027, 21:44, the owner: «two versions one for free and for who paied». The free way in: he sees how
                much, what his own cards return and his commitments; what ريال+ suggests stays locked. The choice is
                counted by its name alone. */}
            <button
              type="button"
              onClick={() => {
                count("journey_step", { step: "free" });
                onFree();
              }}
              className="focus-ring-light !mt-2 flex min-h-[48px] w-full items-center justify-center rounded-full text-[15px] font-bold text-white/85 underline underline-offset-4"
              data-testid="go-free"
            >
              كمّل بالنسخة المجانية
            </button>
            <p className="!mt-0 text-center text-[13px] leading-[1.8] text-white/50" data-testid="free-says">تشوف كم توفّر، وبطاقاتك والتزاماتك. المقترحات تبقى مقفولة.</p>
            <p className="pt-2.5 text-center text-[13px] leading-[1.8] text-white/40">تقدير من الأرقام اللي كتبتها. العائد والسعر الفعلي حسب شروط البنوك والشركات.</p>
          </>
        )}
      </Foot>
    </>
  );
}

export default function Start() {
  const [, go] = useLocation();
  const [user, setUser] = useState(() => currentUser());
  const journey = journeyOf(user);
  const [step, setStep] = useState(() => Math.min(STEPS.length - 1, Math.max(0, Number(journey.step) || 0)));

  // Someone whose result is already open has no journey to walk: the app is his.
  useEffect(() => {
    if (journey.unlocked) go("/home", { replace: true });
  }, [journey.unlocked, go]);

  // The stage is dark, so the browser's own bar and the ground behind the page are too, while this page is up.
  useEffect(() => {
    const meta = document.querySelector('meta[name="theme-color"]');
    const before = { theme: meta?.getAttribute("content"), ground: document.body.style.backgroundColor };
    meta?.setAttribute("content", STAGE);
    document.body.style.backgroundColor = STAGE;
    return () => {
      if (meta && before.theme) meta.setAttribute("content", before.theme);
      document.body.style.backgroundColor = before.ground;
    };
  }, []);

  // Each step reached is counted once a visit, by its name alone.
  const counted = useRef(new Set());
  useEffect(() => {
    window.scrollTo(0, 0);
    if (counted.current.has(step)) return;
    counted.current.add(step);
    count("journey_step", { step: STEPS[step] });
  }, [step]);

  // The browser's Back goes one step back in the journey, as the arrow on the page does (23 Dec 2026: from any
  // step it left the journey for the front page, and on a phone Back is the gesture people use). From the second
  // step on, the journey keeps one entry of its own in the browser's history, at the same address: Back takes
  // it, the journey goes a step back, and puts the entry back while there is still a step to go back to. On the
  // first step there is none, so Back leaves for the front page as it should.
  const stepNow = useRef(step);
  stepNow.current = step;
  const leaving = useRef(false);
  useEffect(() => {
    if (journey.unlocked) return undefined;
    const onPop = () => {
      if (leaving.current) return;
      // Back onto the journey's own entry: a sheet above it closed (nothing to do), or, on the first step, the
      // browser's Forward after a Back, which goes on to the step he came back from.
      if (entryState().rpJourney) {
        if (stepNow.current === 0) setStep(1);
        return;
      }
      const before = Math.max(0, stepNow.current - 1);
      if (before === stepNow.current) return;
      if (before > 0) pushMark({ rpJourney: true });
      setStep(before);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [journey.unlocked]);
  useEffect(() => {
    if (journey.unlocked) return;
    if (step > 0 && !entryState().rpJourney) pushMark({ rpJourney: true });
    // The step he is on is the one a reload comes back to, also after going back (it kept the furthest step).
    const kept = journeyOf(currentUser());
    if (Number(kept.step) !== step && (step > 0 || kept.step != null)) base44.auth.updateMe({ journey: { ...kept, step } }).catch(() => {});
  }, [step, journey.unlocked]);

  const save = async (patch, next) => {
    const now = await base44.auth.updateMe({ ...patch, journey: { ...journeyOf(currentUser()), step: next } });
    setUser(now);
    setStep(next);
  };
  // The arrow takes the same road as the browser's Back, so the two never disagree about where he is.
  const back = () => (entryState().rpJourney ? window.history.back() : setStep((value) => Math.max(0, value - 1)));
  // `to` is where he goes with his result open: the cards, or the form that keeps it for him.
  // `full`: the version he enters on (lib/tier.js). Every way in but «كمّل بالنسخة المجانية» opens the full one.
  const open = async (to, full = true) => {
    const target = typeof to === "string" ? to : "/home";
    await base44.auth.updateMe({ journey: { ...journeyOf(currentUser()), unlocked: true, unlocked_at: new Date().toISOString(), full: full !== false } });
    // The result takes the journey's place in the browser's history: Back from the result then leaves for the page
    // before the journey, instead of landing on the journey and being sent to the result again (a Back press that
    // did nothing). The journey's own entry is taken out first.
    leaving.current = true;
    if (entryState().rpJourney) {
      await new Promise((done) => {
        const on = () => {
          window.removeEventListener("popstate", on);
          done();
        };
        window.addEventListener("popstate", on);
        window.history.back();
        window.setTimeout(on, 600);
      });
    }
    go(target, { replace: true });
  };

  if (journey.unlocked) return null;
  const name = String(user.full_name || "").trim();

  return (
    <div className="relative min-h-screen overflow-x-clip text-[#FFF4EC]" style={{ backgroundColor: STAGE }} data-testid="journey">
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(120%_80%_at_50%_30%,transparent_42%,rgba(0,0,0,0.62)_100%)]" aria-hidden />
      <div className="cine-grain pointer-events-none fixed inset-0 z-30" aria-hidden />

      <div className="relative mx-auto flex min-h-[100svh] w-full max-w-[430px] flex-col px-6 pb-6 pt-5">
        <header className="flex items-center gap-3">
          {step > 0 ? (
            <button type="button" onClick={back} aria-label="الخطوة اللي قبل" className={`${focus} grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white/10`} data-testid="back">
              <ArrowRight className="h-[18px] w-[18px]" />
            </button>
          ) : (
            // out of the app, to the site's front page: without loading the page again, which would start him afresh
            <Link href="~/" aria-label="ريال+: الصفحة الأولى" className={`${focus} grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white/10`} data-testid="journey-home">
              <Logo tone="dark" gap="#352A33" title="" className="h-7 w-7" />
            </Link>
          )}
          <div className="flex flex-1 gap-1.5" role="progressbar" aria-valuemin={1} aria-valuemax={STEPS.length} aria-valuenow={step + 1} aria-label="خطوات البداية">
            {STEPS.map((id, index) => (
              <i key={id} className={`h-1 flex-1 rounded-full transition-colors duration-500 ${index <= step ? "bg-brand" : "bg-white/[0.14]"}`} />
            ))}
          </div>
          <span className="num w-8 shrink-0 text-end text-[13px] font-bold text-white/45">
            {step + 1}/{STEPS.length}
          </span>
        </header>

        <main key={step} className="cine-in flex flex-1 flex-col pt-8" data-testid={`step-${STEPS[step]}`}>
          {step === 0 && <NameStep value={name} onNext={(value) => save({ full_name: value }, 1)} />}
          {step === 1 && <SpendStep name={name} initial={user.card_spend} onNext={(spend) => save({ card_spend: spend }, 2)} />}
          {step === 2 && <CardsStep initial={user.card_wallet} onNext={(slugs) => save({ card_wallet: slugs }, 3)} />}
          {step === 3 && <SubsStep onNext={() => save({}, 4)} />}
          {step === 4 && <TotalStep name={name} onOpen={(to) => open(to, true)} onKeep={() => open(`~${SIGN_UP}`)} onFree={() => open("/home", false)} />}
        </main>
      </div>
    </div>
  );
}
