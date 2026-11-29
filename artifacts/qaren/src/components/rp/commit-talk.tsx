import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Copy, ExternalLink } from "lucide-react";
import { KButton, KChip, KSheet } from "@/components/kit";
import { trackEvent } from "@/lib/analytics";
import { plainText } from "@/lib/bank-sms";
import { copyText } from "@/lib/clipboard";
import { AMOUNT_MAX, amountOf, everyLabel, type Commitment } from "@/lib/commitments";
import { agreed, talkOf, type TalkPlan } from "@/lib/negotiate";
import { NEEDS, money } from "@/lib/subs-catalog";
import { formatDate } from "@/lib/format";

/**
 * «فاوض» (29 Nov 2026; lib/negotiate.ts has its rules): the talk prepared for one commitment. What he can lean on,
 * each with its page and the day it was read; the messages in the order he would send them, one tap to copy each;
 * and what came of it. He sends them himself: we speak to no company in his place.
 *
 * What came of it changes the commitment and nothing else: a lower amount is kept (and what it keeps a year joins
 * «وفّرت مع ريال+»); a card's fee the bank waived is taken off the active list; a refusal opens the cheaper
 * alternatives when there are any. No new field is kept for it.
 */
const toAmount = (text: string): number | null => {
  const n = Number(plainText(text).replace(/,/g, "").trim());
  return Number.isFinite(n) && n > 0 && n <= AMOUNT_MAX ? Math.round(n * 100) / 100 : null;
};

type Stage = "talk" | "won" | "lost" | "done";

export function TalkSheet({
  item,
  all,
  today,
  cheaper,
  onClose,
  onNeed,
  onChange,
  onWaived,
  onCheaper,
}: {
  item: Commitment | null;
  all: Commitment[];
  today: string;
  /** Whether a cheaper published alternative exists for it, for «شوف الأرخص» after a refusal. */
  cheaper: boolean;
  onClose: () => void;
  onNeed: (c: Commitment, needGb: number | null) => void;
  onChange: (c: Commitment, next: Commitment) => void;
  onWaived: (c: Commitment) => void;
  onCheaper: (c: Commitment) => void;
}) {
  const live = useMemo(() => (item ? talkOf(item, all, today) : null), [item, all, today]);
  // A fee the bank waived leaves the active list, and with it its talk: the sheet keeps the talk it opened with, so
  // it can still say what was kept.
  const opened = useRef<{ id: string; plan: TalkPlan } | null>(null);
  if (item && live) opened.current = { id: item.id, plan: live };
  const plan = live ?? (item && opened.current?.id === item.id ? opened.current.plan : null);
  const [stage, setStage] = useState<Stage>("talk");
  const [copied, setCopied] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [bad, setBad] = useState(false);
  const [kept, setKept] = useState(0);
  useEffect(() => {
    setStage("talk");
    setCopied(null);
    setFailed(null);
    setText("");
    setBad(false);
    setKept(0);
  }, [item?.id]);
  if (!item || !plan) return null;

  const pays = amountOf(item);
  // Another company's published price among the levers: what is left to him when the talk fails and the list holds
  // no alternative to move to (a line his statement found, whose plan we do not know).
  const elsewhere = plan.kind === "mobile" ? plan.levers.filter((l) => !!l.source && !l.textAr.startsWith("باقتك")) : [];
  const copy = async (id: string, message: string) => {
    const ok = await copyText(message);
    setCopied(ok ? id : null);
    setFailed(ok ? null : id);
    if (ok) trackEvent("talk_copy", { kind: plan.kind, step: id });
  };
  const save = () => {
    const amount = toAmount(text);
    if (amount == null || amount >= pays) return setBad(true);
    const next = agreed(item, amount);
    setKept(Math.round(next.switched - item.switched));
    onChange(item, next);
    trackEvent("talk_result", { kind: plan.kind, result: "lower" });
    setStage("done");
  };

  const foot =
    stage === "talk" ? (
      <div className="cm-did cmtk-ask" data-testid="talk-ask">
        <b>وش صار؟</b>
        <KButton
          block
          onClick={() => {
            setText(plan.target != null && plan.target < pays ? String(plan.target) : "");
            setBad(false);
            setStage("won");
          }}
          testId="button-talk-won"
        >
          خفّضوا لي
        </KButton>
        <KButton
          block
          variant="secondary"
          onClick={() => {
            trackEvent("talk_result", { kind: plan.kind, result: "refused" });
            setStage("lost");
          }}
          testId="button-talk-lost"
        >
          رفضوا
        </KButton>
      </div>
    ) : stage === "won" ? (
      <div className="cm-did">
        <KButton block onClick={save} testId="button-talk-save">
          احفظ المبلغ الجديد
        </KButton>
        {plan.kind === "card" ? (
          <KButton
            block
            variant="secondary"
            onClick={() => {
              setKept(Math.round(pays));
              onWaived(item);
              trackEvent("talk_result", { kind: plan.kind, result: "waived" });
              setStage("done");
            }}
            testId="button-talk-waived"
          >
            أعفوني منها كاملة
          </KButton>
        ) : null}
        <KButton block variant="secondary" onClick={() => setStage("talk")} testId="button-talk-back">
          رجوع
        </KButton>
      </div>
    ) : stage === "lost" ? (
      <div className="cm-did">
        {cheaper ? (
          <KButton block onClick={() => onCheaper(item)} testId="button-talk-cheaper">
            شوف الأرخص
          </KButton>
        ) : null}
        <KButton block variant={cheaper ? "secondary" : "primary"} onClick={onClose} testId="button-talk-close">
          تمام
        </KButton>
      </div>
    ) : (
      <KButton block onClick={onClose} testId="button-talk-close">
        تمام
      </KButton>
    );

  return (
    <KSheet open onOpenChange={(v) => !v && onClose()} title={`فاوض: ${item.name}`} line={`تدفع الحين ${money(pays)} ريال، ${everyLabel(item.every)}.`} foot={foot}>
      {stage === "talk" ? (
        <div className="cmtk" data-testid="talk">
          <p className="dy-form-lead" data-testid="talk-lead">
            الرسائل جاهزة، وأنت اللي ترسلها. ريال+ ما يكلّم الشركة عنك، وما يطلب كلمة سر.
          </p>
          {plan.askNeed ? (
            <div className="cmtk-need" data-testid="talk-need">
              <b>كم جيجا تحتاج بالشهر؟</b>
              <div className="cmtk-chips" role="radiogroup" aria-label="كم جيجا تحتاج بالشهر">
                {NEEDS.map((n) => (
                  <KChip key={n.label} as="radio" chosen={item.needGb !== undefined && item.needGb === n.gb} onClick={() => onNeed(item, n.gb)} testId={`talk-need-${n.gb ?? "all"}`}>
                    {n.label}
                  </KChip>
                ))}
              </div>
            </div>
          ) : null}
          {plan.target != null && plan.yearly != null && plan.yearly >= 1 ? (
            <p className="cmtk-target" data-testid="talk-target">
              اطلب <b>{money(plan.target)}</b> ريال بالشهر: توفّر <b>{money(Math.round(plan.yearly))}</b> ريال بالسنة.
            </p>
          ) : null}
          {plan.levers.length > 0 ? (
            <>
              <h3 className="cmtk-h">استند على</h3>
              <ul className="cm-list" data-testid="talk-levers">
                {plan.levers.map((l) => (
                  <li key={l.textAr} className="cm-alt">
                    <p>{l.textAr}</p>
                    {l.source ? (
                      <a className="k k-link" href={l.source} target="_blank" rel="noopener noreferrer">
                        {l.readOn ? `من صفحتها، قرأناها يوم ${formatDate(l.readOn)}` : "من صفحتها"}
                        <ExternalLink aria-hidden />
                      </a>
                    ) : null}
                  </li>
                ))}
              </ul>
            </>
          ) : null}
          <h3 className="cmtk-h">الرسائل بالترتيب</h3>
          <ol className="cmtk-msgs" data-testid="talk-messages">
            {plan.messages.map((m, i) => (
              <li key={m.id} className="cmtk-msg" data-testid={`talk-msg-${m.id}`}>
                <b>
                  {i + 1}. {m.whenAr}
                </b>
                <p className="cmtk-text" dir="rtl">
                  {m.textAr}
                </p>
                <KButton size="row" variant="secondary" onClick={() => void copy(m.id, m.textAr)} testId={`button-talk-copy-${m.id}`}>
                  {copied === m.id ? (
                    <>
                      <Check aria-hidden /> انتسخت
                    </>
                  ) : (
                    <>
                      <Copy aria-hidden /> انسخ الرسالة
                    </>
                  )}
                </KButton>
                {failed === m.id ? <span className="dy-bad">متصفحك ما سمح بالنسخ. حدّد النص وانسخه بيدك.</span> : null}
              </li>
            ))}
          </ol>
          <p className="dy-form-lead" data-testid="talk-where">
            وين ترسلها: {plan.whereAr}
          </p>
        </div>
      ) : stage === "won" ? (
        <div className="cmtk" data-testid="talk-won">
          <label className={`dy-field${bad ? " is-bad" : ""}`}>
            <span>كم صار المبلغ؟</span>
            <span className="dy-input">
              <input inputMode="decimal" value={text} onChange={(e) => (setText(e.target.value), setBad(false))} placeholder={String(pays)} data-testid="input-talk-amount" />
              <small>ريال</small>
            </span>
            {bad ? <span className="dy-bad">اكتب مبلغ أقل من {money(pays)}</span> : null}
          </label>
        </div>
      ) : stage === "lost" ? (
        <div className="cmtk" data-testid="talk-lost">
          <p className="dy-form-lead">{cheaper ? "ما عليه. فيه سعر منشور أرخص عند غيرهم، تقدر تبدّل له." : elsewhere.length > 0 ? "ما عليه. السعر المنشور عند غيرهم ما زال قدامك:" : "ما عليه. تقدر تجرّب مرة ثانية قبل موعد التجديد."}</p>
          {!cheaper && elsewhere.length > 0 ? (
            <ul className="cm-list">
              {elsewhere.map((l) => (
                <li key={l.textAr} className="cm-alt">
                  <p>{l.textAr}</p>
                  {l.source ? (
                    <a className="k k-link" href={l.source} target="_blank" rel="noopener noreferrer">
                      {l.readOn ? `من صفحتها، قرأناها يوم ${formatDate(l.readOn)}` : "من صفحتها"}
                      <ExternalLink aria-hidden />
                    </a>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : (
        <div className="cmtk" data-testid="talk-done">
          <p className="cmtk-target">
            مبروك. وفّرت <b>{money(kept)}</b> ريال بالسنة، وانضافت لـ«وفّرت مع ريال+».
          </p>
        </div>
      )}
    </KSheet>
  );
}
