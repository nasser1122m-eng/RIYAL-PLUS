import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeftRight, Check, Copy, ExternalLink, MessageSquareText } from "lucide-react";
import { KButton, KChip, KSheet } from "@/components/kit";
import { trackEvent } from "@/lib/analytics";
import { plainText } from "@/lib/bank-sms";
import { copyText } from "@/lib/clipboard";
import { AMOUNT_MAX, amountOf, everyLabel, type Commitment } from "@/lib/commitments";
import { agreed, moved, talkOf, type TalkLever, type TalkPlan } from "@/lib/negotiate";
import { NEEDS, NET_SPEEDS, money, wholeRiyals } from "@/lib/subs-catalog";
import { formatDate } from "@/lib/format";

/**
 * «فاوض» (29 Nov 2026; lib/negotiate.ts has its rules): the talk prepared for one commitment. What he can lean on,
 * each with its page and the day it was read; the messages in the order he would send them, one tap to copy each;
 * and what came of it. He sends them himself: we speak to no company in his place.
 *
 * The same night the owner asked for a way that is sure, or close to it. Asking is never sure, so the sheet says what
 * is: when a published price stands under what he pays, he either gets a lower price where he is, or moves to that
 * price («يخفّضون لك، أو تبدّل»), and the figure shown is what the move keeps him. With no such price the sheet says
 * there is nothing to lean on. It asks first what it needs to find a price (the internet his line needs, the speed
 * that is enough at home) and shows nothing else until he answers.
 *
 * What came of it changes the commitment and nothing else: a lower amount is kept (and what it keeps a year joins
 * «وفّرت مع ريال+»); a card's fee the bank waived is taken off the active list; after a refusal he can say he moved to
 * the published price, and the commitment becomes that one. No new field is kept for it.
 */
const toAmount = (text: string): number | null => {
  const n = Number(plainText(text).replace(/,/g, "").trim());
  return Number.isFinite(n) && n > 0 && n <= AMOUNT_MAX ? Math.round(n * 100) / 100 : null;
};

type Stage = "talk" | "won" | "lost" | "done";

/** A lever as the sheet lists it: the fact, and the page it was read from. */
function LeverLine({ lever, children }: { lever: TalkLever; children?: React.ReactNode }) {
  return (
    <li className="cm-alt">
      <p>{lever.textAr}</p>
      {lever.source ? (
        <a className="k k-link" href={lever.source} target="_blank" rel="noopener noreferrer">
          {lever.readOn ? `من صفحتها، قرأناها يوم ${formatDate(lever.readOn)}` : "من صفحتها"}
          <ExternalLink aria-hidden />
        </a>
      ) : null}
      {children}
    </li>
  );
}

export function TalkSheet({
  item,
  all,
  today,
  cheaper,
  onClose,
  onNeed,
  onSpeed,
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
  onSpeed: (c: Commitment, needMbps: number) => void;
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
  // The published prices he can move to when they refuse, the bigger saving first.
  const movable = plan.levers.filter((l) => l.move && l.move.yearly >= 1).sort((a, b) => (b.move?.yearly ?? 0) - (a.move?.yearly ?? 0));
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
  const move = (lever: TalkLever) => {
    if (!lever.move) return;
    const next = moved(item, lever.move);
    setKept(Math.round(next.switched - item.switched));
    onChange(item, next);
    trackEvent("talk_result", { kind: plan.kind, result: "moved" });
    setStage("done");
  };

  const foot =
    stage === "talk" ? (
      plan.waiting ? undefined : (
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
      )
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
        ) : plan.kind === "card" ? (
          <KButton block href="/my-wallet" testId="button-talk-wallet">
            افتح بطاقاتي
          </KButton>
        ) : null}
        <KButton block variant={cheaper || plan.kind === "card" ? "secondary" : "primary"} onClick={onClose} testId="button-talk-close">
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
          {plan.ask === "gb" ? (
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
          ) : plan.ask === "mbps" ? (
            <div className="cmtk-need" data-testid="talk-need">
              <b>أي سرعة تكفيك في البيت؟</b>
              <div className="cmtk-chips" role="radiogroup" aria-label="أي سرعة تكفيك في البيت">
                {NET_SPEEDS.map((n) => (
                  <KChip key={n} as="radio" chosen={item.needMbps === n} onClick={() => onSpeed(item, n)} testId={`talk-speed-${n}`}>
                    {n} ميجا
                  </KChip>
                ))}
              </div>
            </div>
          ) : null}
          {plan.waiting ? null : (
            <>
              {plan.sure != null ? (
                // What is sure: a published price stands under what he pays, so a refusal still leaves him the move.
                <div className="cmtk-sure" data-testid="talk-sure">
                  <div className="cmtk-two">
                    <span className="cmtk-way">
                      <MessageSquareText aria-hidden />
                      <b>يخفّضون لك</b>
                      <span>وتبقى معهم</span>
                    </span>
                    <span className="cmtk-or">أو</span>
                    <span className="cmtk-way">
                      <ArrowLeftRight aria-hidden />
                      <b>تبدّل</b>
                      <span>للسعر المنشور</span>
                    </span>
                  </div>
                  <p className="cmtk-target">
                    في الحالتين توفّر لغاية <b>{money(wholeRiyals(plan.sure))}</b> ريال بالسنة.
                  </p>
                </div>
              ) : plan.target != null && plan.yearly != null && plan.yearly >= 1 ? (
                <p className="cmtk-target" data-testid="talk-target">
                  اطلب <b>{money(plan.target)}</b> ريال بالشهر: توفّر <b>{money(wholeRiyals(plan.yearly))}</b> ريال بالسنة.
                </p>
              ) : plan.levers.length === 0 ? (
                <p className="cmtk-none" data-testid="talk-none">
                  ما لقينا سعر منشور أقل من اللي تدفعه. اسأل عن عرض، والنتيجة غير مضمونة.
                </p>
              ) : null}
              {plan.levers.length > 0 ? (
                <>
                  <h3 className="cmtk-h">استند على</h3>
                  <ul className="cm-list" data-testid="talk-levers">
                    {plan.levers.map((l) => (
                      <LeverLine key={l.textAr} lever={l} />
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
              <p className="dy-form-lead" data-testid="talk-lead">
                أنت اللي ترسلها. ريال+ ما يكلّم الشركة عنك، وما يطلب كلمة سر.
              </p>
            </>
          )}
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
          <p className="dy-form-lead">
            {cheaper
              ? "ما عليه. فيه سعر منشور أرخص، تقدر تبدّل له."
              : movable.length > 0
                ? "ما عليه. السعر المنشور ما زال قدامك. لو بدّلت، علّمها هنا:"
                : plan.kind === "card"
                  ? "ما عليه. «بطاقاتي» تحسب لك هل البطاقة ترجّع أكثر من رسومها."
                  : "ما عليه. تقدر تجرّب مرة ثانية قبل موعد التجديد."}
          </p>
          {!cheaper && movable.length > 0 ? (
            <ul className="cm-list" data-testid="talk-moves">
              {movable.map((l, i) => (
                <LeverLine key={l.textAr} lever={l}>
                  <p className="cm-alt-save">وفّر {money(wholeRiyals(l.move?.yearly ?? 0))} ريال بالسنة</p>
                  <KButton size="row" variant="secondary" onClick={() => move(l)} testId={`button-talk-move-${i}`}>
                    بدّلت لها
                  </KButton>
                </LeverLine>
              ))}
            </ul>
          ) : null}
          {(cheaper || movable.length > 0) && plan.moveNoteAr ? (
            <p className="dy-form-lead" data-testid="talk-move-note">
              {plan.moveNoteAr}{" "}
              {plan.moveSource ? (
                <a className="k k-link" href={plan.moveSource.url} target="_blank" rel="noopener noreferrer">
                  {plan.moveSource.labelAr}، قرأناها يوم {formatDate(plan.moveSource.readOn)}
                  <ExternalLink aria-hidden />
                </a>
              ) : null}
            </p>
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
