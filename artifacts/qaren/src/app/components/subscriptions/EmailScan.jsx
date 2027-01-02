import { useEffect, useMemo, useRef, useState } from "react";
import { Loader2, LockKeyhole, X } from "lucide-react";
import { base44 } from "@/app/api/base44Client";
import { gmailConfigured, prepareGmail } from "@/lib/email-auth";
import { retainDrafts } from "@/lib/email-review";
import { createGmailScan, MailboxError, scanGmail, scanGmailQuick } from "@/lib/email-providers";
import { parseEmail, currentEmailSuggestions, isCurrentSuggestion, summarizeEmails, emailVerificationTargets } from "@/lib/email-subscriptions";
import EmailReview from "./EmailReview";

const WAITING_FOR_GOOGLE = "بانتظار موافقتك في Google…";
const GOOGLE_WAIT_MS = 5 * 60 * 1000;

function GoogleIcon() {
  return (
    <svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z"/>
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65Z"/>
      <path fill="#FBBC05" d="M10.53 28.59C10.05 27.14 9.77 25.6 9.77 24s.28-3.14.76-4.59l-7.98-6.19A23.8 23.8 0 0 0 0 24c0 3.88.93 7.54 2.56 10.78l7.97-6.19Z"/>
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.31-8.16 2.31-6.26 0-11.57-4.22-13.47-9.91l-7.97 6.19C6.51 42.62 14.62 48 24 48Z"/>
    </svg>
  );
}

function ScanProgress({ progress, count }) {
  const { checked, total, skipped, phase, waitUntil } = progress;
  const processed = checked + skipped;
  const percentage = total ? Math.min(99, Math.floor(100 * processed / total)) : null;
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!waitUntil) return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [waitUntil]);
  if (progress.quick) {
    const searching = progress.quick === "search";
    return (
      <div className="grid gap-2 rounded-2xl bg-[#F4ECE5] p-4" data-testid="gmail-progress">
        <strong className="text-[15px]">{searching ? "نبحث عن الدفعات والتجديدات الأخيرة" : "نتحقق من التجديد والإلغاء"}</strong>
        {searching
          ? <p>نبحث بالعربية والإنجليزية ونختار رسائل من خدمات مختلفة.</p>
          : <>
              <progress aria-label="تقدّم مراجعة الرسائل" className="h-2 w-full accent-[#b8381c]" value={processed} max={Math.max(1, progress.planned)} />
              <p>راجعنا {checked} من {progress.planned} رسالة مختارة</p>
            </>}
        <strong className="text-brand-deep">نتائج أولية قبل التحقق ({count})</strong>
        <p className="text-ink-soft">نعرض النتائج تلقائيًا عند انتهاء الفحص السريع.</p>
      </div>
    );
  }
  return (
    <div className="grid gap-2 rounded-2xl bg-[#F4ECE5] p-4" data-testid="gmail-progress">
      <div className="flex items-center justify-between gap-1 text-[15px] font-bold">
        <span>{phase === "priority" ? "نفحص الفواتير والتجديدات أولًا" : "نفحص بقية البريد"}</span>
        {percentage !== null && <bdi>{percentage}%</bdi>}
      </div>
      {percentage !== null && <progress aria-label="تقدّم فحص البريد" className="h-2 w-full accent-[#b8381c]" value={percentage} max={100} />}
      <p>فحصنا <bdi>{checked}</bdi>{total > 0 && <> من حوالي <bdi>{total}</bdi></>} رسالة</p>
      {skipped > 0 && <p>تعذّر فحص {skipped} رسالة</p>}
      <strong className="text-brand-deep">نتائج أولية قبل التحقق ({count})</strong>
      {waitUntil > now && <p role="status">بنحاول الاتصال بـ Gmail مرة ثانية بعد {Math.ceil((waitUntil - now) / 1000)} ثانية.</p>}
      <p className="text-ink-soft">اترك الصفحة مفتوحة. تقدر توقف مؤقتًا وتراجع النتائج، ثم تستأنف من نفس الحساب. إذا انتهى إذن Google بنطلب منك الربط من جديد.</p>
    </div>
  );
}

export default function EmailScan({ onClose, onSaved }) {
  const [authorize, setAuthorize] = useState(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [accounts, setAccounts] = useState([]);
  const [includeReceipts, setIncludeReceipts] = useState(false);
  const [evidence, setEvidence] = useState([]);
  const [drafts, setDrafts] = useState({});
  const [existing, setExisting] = useState([]);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState("");
  const [progress, setProgress] = useState(null);
  const [matchCount, setMatchCount] = useState(0);
  const sessions = useRef(new Map());
  const current = useRef(null);
  const root = useRef(null);
  const matches = useMemo(() => summarizeEmails(evidence), [evidence]);
  const suggestions = matches.filter(isCurrentSuggestion);
  const cancelledCount = matches.filter(item => item.status === "cancelled").length;
  const unverifiedCount = matches.filter(item => item.status === "uncertain").length;
  useEffect(() => {
    if (!gmailConfigured) return;
    let disposed = false;
    prepareGmail().then(run => { if (!disposed) setAuthorize(() => run); })
      .catch(() => { if (!disposed) setFailed(true); });
    return () => { disposed = true; current.current?.abort(); current.current = null; };
  }, [attempt]);

  // The mutable per-account checkpoint is in memory only. Publish a small
  // snapshot for review after completion, pause, or an interrupted request.
  function publish() {
    const sources = [...sessions.current.values()];
    const rows = sources.flatMap(source => source.rows);
    if (Object.keys(drafts).length) setDrafts(retainDrafts(suggestions, currentEmailSuggestions(rows), drafts));
    setEvidence(rows);
    setAccounts(sources.map(({ scan, quick, seconds, pdfEnabled }) => ({
      pdfEnabled, checkedPdfs:scan.receiptPdfs, matchedPdfs:scan.matchedPdfs,
      address: scan.account, quick, seconds, searches: scan.searches, candidates: scan.candidates, partial: scan.quick !== "ready", checked: scan.checked, skipped: scan.skipped, done: scan.phase === "done",
    })));
  }
  function removeAccount(address) {
    sessions.current.delete(address);
    publish();
    setNotice("حذفنا نتائج الحساب من الفحص. لإلغاء إذن القراءة، استخدم رابط إدارة الإذن في Google.");
  }
  function cancel() {
    current.current?.abort();
    current.current = null;
    publish();
    setBusy("");
    setNotice(progress?.quick && progress.account
      ? "أوقفنا الفحص السريع. تقدر تراجع النتائج الحالية أو تختار الفحص الشامل."
      : progress?.account ? "أوقفنا الفحص مؤقتًا. تقدر تراجع النتائج وتستأنف من نفس الحساب قبل إغلاق النافذة."
      : "أوقفنا الفحص. إذا نافذة Google ما زالت مفتوحة، أغلقها قبل المحاولة مرة ثانية.");
  }

  async function connect(resumeAddress) {
    if (!authorize || current.current) return;
    const controller = new AbortController();
    current.current = controller;
    const { signal } = controller;
    const quick = !resumeAddress;
    const source = sessions.current.get(resumeAddress) ?? { scan: createGmailScan(), rows: [] };
    setProgress(null);
    setMatchCount(suggestions.length);
    setBusy(WAITING_FOR_GOOGLE);
    setNotice("");
    const dialog = root.current?.closest('[role="dialog"]');
    if (dialog) dialog.scrollTop = 0;
    const timeout = window.setTimeout(() => {
      if (signal.aborted || current.current !== controller) return;
      controller.abort();
      setNotice("ما وصلنا رد من Google. أغلق نافذة Google القديمة، ثم حاول من جديد.");
    }, GOOGLE_WAIT_MS);
    try {
      const token = await authorize(signal);
      window.clearTimeout(timeout);
      signal.throwIfAborted();
      const started = Date.now();
      setBusy("جاري الاتصال بـ Gmail…");
      const saved = await base44.entities.Subscription.list();
      signal.throwIfAborted();
      setExisting(saved);
      let changed = true;
      const run = quick ? scanGmailQuick : scanGmail;
      await run(token, signal, {
        scan: source.scan,
        ...(includeReceipts && {
          readReceiptPdf: async (bytes, signal) => {
            const {readReceiptPdf} = await import("@/lib/email-receipt-pdf");
            return readReceiptPdf(bytes, signal);
          },
        }),
        onStart(address) {
          const previous = sessions.current.get(address);
          if (previous && previous !== source) throw new MailboxError(previous.scan.phase === "done"
            ? "سبق وفحصنا هذا الحساب. تقدر تختار حساب آخر."
            : "هذا الحساب موجود. تقدر تكمل الفحص من الزر تحت عنوانه.");
          source.quick = quick;
          source.pdfEnabled ||= includeReceipts;
          sessions.current.set(address, source);
          setBusy(quick ? "جاري الفحص السريع…" : "جاري فحص رسائل Gmail…");
        },
        // Check borderline matches for missed renewals too. The review list
        // remains restricted to current evidence after the follow-up.
        verificationTargets: () => emailVerificationTargets(source.rows),
        onMessage(message) {
          const parsed = parseEmail(message);
          if (parsed.row) { source.rows.push(parsed); changed = true; }
        },
        onProgress(info) {
          if (signal.aborted) return;
          setProgress(info);
          if (changed) {
            changed = false;
            const rows = [...sessions.current.values()].flatMap(item => item.rows);
            setMatchCount(currentEmailSuggestions(rows).length);
          }
        },
      });
      signal.throwIfAborted();
      if (quick) {
        if (!source.scan.checked && (source.scan.quick === "partial" || source.scan.skipped)) {
          // An interrupted read has no usable result. Keep the quick scan
          // available instead of sending this account to a full scan.
          sessions.current.delete(source.scan.account);
          setNotice("انقطع الفحص قبل ما نقدر نراجع الرسائل. حاول مرة ثانية وخلّ الصفحة مفتوحة.");
          return;
        }
        source.seconds = Math.max(1, Math.ceil((Date.now() - started) / 1000));
        setNotice(source.scan.quick === "partial" ? "ما اكتملت كل عمليات البحث. نعرض لك النتائج المتاحة." :
          !source.scan.checked ? "ما لقينا رسائل واضحة للفحص السريع. تقدر تجرّب الفحص الشامل." : "");
      } else setNotice(source.scan.checked || source.scan.skipped ? "" : "ما لقينا رسائل في هذا الحساب.");
    } catch (error) {
      if (quick && source.scan.account && !source.scan.checked) sessions.current.delete(source.scan.account);
      if (!signal.aborted) setNotice(error instanceof MailboxError ? error.message :
        "ما اكتمل الربط مع Google. تأكد من السماح بالنوافذ المنبثقة وإذن القراءة، ثم حاول مرة ثانية.");
    } finally {
      window.clearTimeout(timeout);
      if (current.current === controller) {
        current.current = null;
        publish();
        setBusy("");
      }
    }
  }

  return (
    <div ref={root} className="grid min-w-0 gap-3 text-[13px] leading-6">
      {notice && <p role="status" className="rounded-2xl bg-[#FFEBC3] p-3 text-[#73420B]">{notice}</p>}
      {busy ? (
        <>
          <p role="status" className="flex items-center justify-center gap-2 py-4"><Loader2 size={19} className="animate-spin" />{busy}</p>
          {busy === WAITING_FOR_GOOGLE && (
            <p className="text-center text-ink-soft">إذا منع Google الربط، أغلق نافذته واضغط «إيقاف الفحص». تقدر تكمّل بدون ربط البريد.</p>
          )}
          {progress && <ScanProgress progress={progress} count={matchCount} />}
          <button type="button" data-testid="gmail-pause" className="btn-soft" onClick={cancel}>
            {progress?.quick ? "عرض النتائج الآن" : progress?.account ? "إيقاف مؤقت ومراجعة النتائج" : "إيقاف الفحص"}
          </button>
        </>
      ) : (
        <>
          {!accounts.length ? (
            <div className="flex gap-2.5 rounded-2xl bg-[#F4ECE5] p-3.5 text-ink-soft">
              <LockKeyhole size={18} className="mt-1 shrink-0" aria-hidden="true" />
              <div>
                <strong className="block text-[15px] text-ink">فحص سريع خلال نحو 45 ثانية بعد الربط</strong>
                <p className="mt-1">نراجع آخر شهرين، ونرجع حتى 13 شهر للاشتراكات الأطول ورسائل الإلغاء. نتحقق من آخر دفعة أو تجديد ونستبعد الاشتراكات القديمة والملغاة.</p>
                <p className="mt-2">إذن Google يسمح بقراءة كامل البريد. التحليل على جهازك فقط. ما نرسل رسائلك أو مرفقاتك لخوادم ريال+.</p>
              </div>
            </div>
          ) : (
            <div className="min-w-0 rounded-2xl bg-[#F4ECE5] p-3">
              <strong>نتائج Gmail</strong>
              {accounts.map(account => (
                <div key={account.address} className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <bdi className="block break-all">{account.address}</bdi>
                    <p className="text-ink-soft" data-testid="gmail-summary">
                      {account.quick ? (account.partial ? "فحص سريع جزئي" : "فحص سريع") : account.done ? "انتهى الفحص" : "فحص جزئي"}
                      {account.quick && account.seconds && <> · {account.seconds} ثانية</>}
                      {" · "}{account.checked} {account.quick ? "رسالة مختارة" : "رسالة مفحوصة"}
                    </p>
                    {account.pdfEnabled && <p data-testid="gmail-pdf-result" className="text-ink-soft">
                      {account.matchedPdfs ? "حلّلنا إيصالات PDF على جهازك · " + account.matchedPdfs : account.checkedPdfs ?
                        "ما قدرنا نقرأ تفاصيل كافية من المرفقات. استخدمنا نصوص الرسائل." : "ما لقينا مرفق PDF مطابق ضمن الرسائل المختارة."}
                    </p>}
                    {account.quick && account.searches > 0 && <p className="text-ink-soft">نتائج البحث الأولية · {account.candidates} رسالة عبر {account.searches} عملية بحث</p>}
                    {account.skipped > 0 && <p>تعذّر فحص {account.skipped} رسالة</p>}
                    {!account.done && <button type="button" disabled={!authorize} data-testid="gmail-resume"
                      className="focus-ring min-h-11 font-bold text-brand-deep"
                      onClick={() => connect(account.address)}>{account.quick ? "فحص شامل (اختياري)" : "استئناف الفحص"}</button>}
                  </div>
                  <button type="button" className="focus-ring grid h-11 w-11 shrink-0 place-items-center" aria-label={"احذف نتائج " + account.address}
                    onClick={() => removeAccount(account.address)}><X size={16} /></button>
                </div>
              ))}
              {accounts.some(a => a.quick) && <p className="text-ink-soft">راجعنا رسائل مختارة من آخر شهرين، وحتى 13 شهر للاشتراكات الأطول والإلغاءات. الفحص الشامل قد يستغرق ساعات.</p>}
            </div>
          )}
          <label className="flex items-start gap-2.5 rounded-2xl border border-ink/10 bg-white p-3.5">
            <input type="checkbox" className="mt-1 h-5 w-5 shrink-0 accent-[#B33B24]" data-testid="gmail-pdfs"
              checked={includeReceipts} onChange={event => setIncludeReceipts(event.target.checked)} />
            <span>
              <strong className="block text-[15px]">ابحث داخل إيصالات PDF أيضًا</strong>
              <span className="text-ink-soft">اختياري لمعرفة السعر وفترة الاشتراك في ChatGPT وClaude. نقرأ أول صفحتين من 4 إيصالات كحد أقصى لكل حساب على جهازك فقط.</span>
            </span>
          </label>
          {failed ? (
            <button type="button" className="btn-soft" onClick={() => { setFailed(false); setAttempt(n => n + 1); }}>
              تعذّر تحميل Google. حاول مرة ثانية
            </button>
          ) : (
            <button className="focus-ring flex min-h-12 items-center justify-center gap-3 rounded-full border border-[#747775] bg-white px-4 text-[15px] font-bold text-[#1F1F1F] shadow-sm enabled:hover:bg-[#F3F6FC] disabled:cursor-not-allowed"
              type="button" data-testid="gmail-connect" disabled={!authorize} onClick={() => connect()}>
              <GoogleIcon />
              {accounts.length ? "اربط حساب Google آخر" : !authorize && gmailConfigured ? "جاري تجهيز Google…" : "المتابعة باستخدام Google"}
            </button>
          )}
          {!gmailConfigured && <p className="text-center font-semibold text-brand-deep" role="status">ربط Gmail غير مفعّل حاليًا.</p>}
          <p className="flex flex-wrap justify-center gap-x-4 text-ink-soft">
            <a className="underline" target="_blank" rel="noopener noreferrer" href="/privacy">الخصوصية</a>
            <a className="underline" target="_blank" rel="noopener noreferrer" href="https://myaccount.google.com/linkedapps">إدارة الإذن في Google</a>
          </p>
          {accounts.some(a => !a.quick && !a.done) && (
            <p className="text-ink-soft">النتائج جزئية وقد تتغيّر. الحفظ أو إغلاق النافذة ينهي جلسة الفحص.</p>
          )}
          {accounts.length > 0 && cancelledCount + unverifiedCount > 0 && (
            <p className="text-ink-soft" data-testid="gmail-exclusions">
              {[
                cancelledCount > 0 && "استبعدنا " + cancelledCount + " بسبب الإلغاء أو انتهاء الاشتراك",
                unverifiedCount > 0 && "ما عرضنا " + unverifiedCount + " لعدم وجود دليل كافٍ على استمرارها",
              ].filter(Boolean).join("، و")}.
            </p>
          )}
          {accounts.length > 0 && (
            <EmailReview drafts={drafts} setDrafts={setDrafts} items={suggestions} existing={existing}
              onClose={onClose} onSaved={onSaved} />
          )}
        </>
      )}
    </div>
  );
}
