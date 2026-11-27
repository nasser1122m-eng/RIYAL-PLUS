import { useEffect, useMemo, useState } from "react";
import { CalendarPlus, Check, ChevronLeft, CircleCheck, CirclePause, CircleX, ExternalLink, MoreVertical, Pencil, Plus, RotateCcw, TrendingDown } from "lucide-react";
import { KButton, KChip, KPageHeader, KSearch, KSheet } from "@/components/kit";
import { GymCardOffers, PowerNext } from "@/components/rp/wallet-subs";
import { trackEvent } from "@/lib/analytics";
import { plainText } from "@/lib/bank-sms";
import {
  AMOUNT_MAX,
  EVERY,
  PAY_WAYS,
  QUICK_NAMES,
  activeFirst,
  alternativesOf,
  amountOf,
  blank,
  calendar,
  commitIcs,
  dateAr,
  daysAr,
  daysBetween,
  everyLabel,
  fromOldPicks,
  fromReady,
  hintOf,
  inactive,
  loadCommit,
  markPaid,
  payCardId,
  readOnOf,
  readyList,
  saveCommit,
  savedOf,
  totals,
  upcoming,
  withCardFees,
  yearlyOf,
  type Alternative,
  type CommitState,
  type Commitment,
  type Every,
  type FeeCard,
  type PayBy,
  type PayCard,
  type Ready,
} from "@/lib/commitments";
import { riyadhNow } from "@/lib/daily";
import { BILL_TYPES, MOBILE_BRANDS, MOBILE_PLANS, POWER, SERVICES, money } from "@/lib/subs-catalog";
import { formatDate } from "@/lib/format";
import "@/components/rp/daily.css";
import "@/components/rp/commitments.css";

/**
 * «التزاماتي» (26 Nov 2026, the owner's brief; lib/commitments.ts has its rules). It takes the place of «خفّض فواتيرك»
 * on the same address and keeps what that page knew: the published plans are the ready list, the cheaper ones are
 * the hint under a row, and the ways to bring a home bill down open from the row's menu.
 *
 * Two tabs only. «قادم»: the next 14 days as a calendar, then what falls due in them. «الكل»: the month's and the
 * year's sums, every active commitment from the dearest a month, and the ones that are paused or cancelled.
 */

const OLD_KEY = "rp-my-subs";
const WEEK_LETTER: Record<string, string> = { الأحد: "ح", الاثنين: "ن", الثلاثاء: "ث", الأربعاء: "ر", الخميس: "خ", الجمعة: "ج", السبت: "س" };

const toAmount = (text: string): number | null => {
  const n = Number(plainText(text).replace(/,/g, "").trim());
  return Number.isFinite(n) && n > 0 && n <= AMOUNT_MAX ? Math.round(n * 100) / 100 : null;
};

const brandOfCommit = (c: Commitment): { nameAr: string; source: string } | null => {
  if (c.ref?.type === "service") {
    const ref = c.ref;
    const s = SERVICES.find((x) => x.id === ref.service);
    return s ? { nameAr: s.nameAr, source: s.source } : null;
  }
  if (c.ref?.type === "mobile") {
    const ref = c.ref;
    const b = MOBILE_BRANDS.find((x) => x.id === MOBILE_PLANS.find((p) => p.id === ref.plan)?.brand);
    return b ? { nameAr: b.nameAr, source: b.source } : null;
  }
  return null;
};

const billOf = (c: Commitment) => (c.ref?.type === "bill" ? (BILL_TYPES.find((b) => b.id === (c.ref as { bill: string }).bill) ?? null) : null);

function download(name: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: "text/calendar;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function Commitments({ pay, cards }: { pay: PayCard | null; cards: FeeCard[] }) {
  const [state, setState] = useState<CommitState>(loadCommit);
  const [kept, setKept] = useState(true);
  // 26 Nov 2026 (the owner: «خلّ التجربة سهلة لعميل أول مرة»): the page opens on his list. The dates are a second
  // view he opens when he wants it, and he sets them from «صرفي».
  const [tab, setTab] = useState<"next" | "all">("all");
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Commitment | null>(null);
  const [menu, setMenu] = useState<Commitment | null>(null);
  const [cancelling, setCancelling] = useState<Commitment | null>(null);
  const [alts, setAlts] = useState<Commitment | null>(null);
  const [ways, setWays] = useState<Commitment | null>(null);
  const [paying, setPaying] = useState<Commitment | null>(null);
  const today = riyadhNow().slice(0, 10);

  const update = (next: CommitState) => {
    setState(next);
    setKept(saveCommit(next));
  };
  const change = (id: string, fn: (c: Commitment) => Commitment) => update({ ...state, items: state.items.map((c) => (c.id === id ? fn(c) : c)) });

  // Once: what «خفّض فواتيرك» kept on this device comes over. Its own key is left as it is.
  useEffect(() => {
    if (state.migrated) return;
    let old: unknown = null;
    try {
      const text = window.localStorage.getItem(OLD_KEY);
      old = text ? JSON.parse(text) : null;
    } catch {
      old = null;
    }
    update({ ...state, migrated: true, items: [...state.items, ...fromOldPicks(old as Parameters<typeof fromOldPicks>[0], today)] });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A card he holds that has a yearly fee is a yearly commitment by its name.
  const cardsKey = cards.map((c) => `${c.id}:${c.annualFee ?? ""}`).join(",");
  useEffect(() => {
    if (!state.migrated) return;
    const next = withCardFees(state, cards);
    if (next !== state) update(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cardsKey, state.migrated]);

  const sums = totals(state.items);
  const saved = savedOf(state.items);
  const active = useMemo(() => activeFirst(state.items), [state.items]);
  // 26 Nov 2026 (the owner: «الهدف الأساسي وين أرخص، وإذا فيه مجال تفاوض»): each commitment leads with what it could
  // cost less, the biggest saving first; dates and reminders are second and live on «صرفي».
  const cheaper = useMemo(() => {
    const rows = active.map((c) => {
      const best = alternativesOf(c, state.items, today).find((a) => a.yearly != null && a.yearly >= 1) ?? null;
      const fixes = billOf(c)?.fixes ?? [];
      return { c, best, ways: fixes.length, talk: fixes.some((f) => f.copyAr) };
    });
    return rows.sort((a, b) => (b.best?.yearly ?? (b.ways ? 0.5 : 0)) - (a.best?.yearly ?? (a.ways ? 0.5 : 0)));
  }, [active, state.items, today]);
  const canSave = Math.round(cheaper.reduce((t, r) => t + (r.best?.yearly ?? 0), 0));
  const withAlt = cheaper.filter((r) => r.best).length;
  const withTalk = cheaper.filter((r) => !r.best && r.ways > 0).length;
  const off = useMemo(() => inactive(state.items), [state.items]);
  const rows = useMemo(() => upcoming(state.items, today), [state.items, today]);
  const days = useMemo(() => calendar(state.items, today), [state.items, today]);

  const paid = (c: Commitment, amount?: number) => {
    change(c.id, (x) => markPaid(x, today, amount));
    trackEvent("commit_paid");
  };
  const askPaid = (c: Commitment) => (c.variable ? setPaying(c) : paid(c));
  const toCalendar = (c: Commitment) => {
    const ics = commitIcs(c, today);
    if (!ics) return setEditing(c);
    download(`riyalplus-${c.id}.ics`, ics);
    trackEvent("commit_calendar");
  };

  return (
    <div className="k k-page cm" dir="rtl" data-testid="commitments">
      <KPageHeader title="التزاماتي" line="أضف اللي تدفعه بشكل متكرر، ونوريك وين تلقاه أرخص، ووين فيه مجال تفاوض على سعره." />

      {state.items.length === 0 ? (
        <div className="cm-first" data-testid="commit-first">
          <b>أضف اللي تدفعه، ونشوف لك وين أرخص</b>
          <span>ابدأ بباقة جوالك واشتراكاتك وفواتيرك. لكل واحد ندوّر لك على سعر أقل منشور لنفس الخدمة، وإذا فيه مجال تفاوض نجهّز لك الرسالة.</span>
        </div>
      ) : (
        <div className="k-chips k-chips--row" role="radiogroup" aria-label="العرض">
          <KChip as="radio" chosen={tab === "all"} onClick={() => setTab("all")} testId="tab-commit-all">
            قائمتي
          </KChip>
          <KChip as="radio" chosen={tab === "next"} onClick={() => setTab("next")} testId="tab-commit-next">
            المواعيد الجاية
          </KChip>
        </div>
      )}

      <KButton block onClick={() => setAdding(true)} testId="button-commit-add">
        <Plus aria-hidden />
        أضف التزام
      </KButton>

      {tab === "next" ? (
        <section className="cm-sec" data-testid="commit-next">
          <p className="cm-explain" data-testid="commit-next-explain">هذي الأربعة عشر يوم الجاية. اليوم اللي تحته نقطة فيه دفعة عليك، وتحتها تفاصيلها.</p>
          <ol className="cm-cal" aria-label="الأيام الأربعة عشر الجاية">
            {days.map((d, i) => (
              <li key={d.date} className={`${i === 0 ? "is-today " : ""}${d.count > 0 ? "has-pay" : ""}`} data-testid={`cal-${d.date}`} aria-label={`${d.weekday} ${dateAr(d.date)}${d.count > 0 ? `، ${d.count === 1 ? "دفعة" : `${d.count} دفعات`}` : ""}`}>
                <span aria-hidden>{WEEK_LETTER[d.weekday]}</span>
                <b aria-hidden>{d.day}</b>
                <i aria-hidden />
              </li>
            ))}
          </ol>
          {rows.length === 0 ? (
            <p className="k-text-2">{active.length === 0 ? "ما أضفت التزام. اضغط «أضف التزام» وابدأ باللي تدفعه كل شهر." : active.some((c) => c.next) ? "ما عليك دفعات في الـ14 يوم الجاية." : "حدّد موعد الدفع لالتزاماتك من تبويب «الكل» عشان تطلع هنا."}</p>
          ) : (
            <ul className="cm-list">
              {rows.map((r) => (
                <li key={r.key} className={`cm-up${r.daysLeft < 0 ? " is-late" : ""}`} data-testid={`up-${r.key}`}>
                  <p className="cm-up-row">
                    <b>{r.kind === "ends" ? `نهاية التجربة أو العقد: ${r.item.name}` : r.item.name}</b>
                    <span className="cm-amount">{money(amountOf(r.item))} ريال</span>
                  </p>
                  <p className="cm-up-when">
                    {daysAr(r.daysLeft)}، {dateAr(r.date)}
                  </p>
                  {r.kind === "ends" ? (
                    <KButton variant="link" onClick={() => setCancelling(r.item)}>
                      كيف ألغيه
                    </KButton>
                  ) : r.daysLeft < 0 ? (
                    <p className="cm-ask">
                      <span>هل دفعته؟</span>
                      <KButton size="row" variant="secondary" onClick={() => askPaid(r.item)} testId={`button-paid-${r.item.id}`}>
                        <Check aria-hidden />
                        دفعته
                      </KButton>
                    </p>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : (
        <section className="cm-sec" data-testid="commit-all">
          {active.length > 0 ? (
            <div className={`cm-save${canSave > 0 ? "" : " is-none"}`} data-testid="commit-can-save">
              {canSave > 0 ? (
                <>
                  <span>تقدر توفّر لغاية</span>
                  <b>
                    {money(canSave)} <small>ريال بالسنة</small>
                  </b>
                  <span>
                    {withAlt === 1 ? "التزام واحد له" : withAlt === 2 ? "التزامين لهم" : `${withAlt} التزامات لها`} سعر أقل منشور لنفس الخدمة
                    {withTalk > 0 ? `، و${withTalk === 1 ? "واحد" : withTalk} فيه طرق تخفّضه` : ""}.
                  </span>
                </>
              ) : (
                <>
                  <b className="cm-save-quiet">{withTalk > 0 ? "فيه طرق تخفّض بعض التزاماتك" : "ما لقينا سعر أقل منشور لالتزاماتك الحين"}</b>
                  <span>{withTalk > 0 ? "افتح «شوف الطرق» تحت الالتزام." : "اختر التزامك من القائمة الجاهزة (جوال، اشتراك، فاتورة) عشان نقارن سعره بالمنشور."}</span>
                </>
              )}
            </div>
          ) : null}
          <div className="cm-sums cm-sums--quiet">
            <p>
              <span>مجموع الشهر</span>
              <b data-testid="sum-month">{money(sums.month)}</b>
              <small>ريال</small>
            </p>
            <p>
              <span>مجموع السنة</span>
              <b data-testid="sum-year">{money(sums.year)}</b>
              <small>ريال</small>
            </p>
          </div>
          {saved > 0 ? (
            <p className="cm-saved" data-testid="commit-saved">
              <TrendingDown aria-hidden />
              وفّرت مع ريال+: <b>{money(Math.round(saved))}</b> ريال بالسنة
            </p>
          ) : null}
          {active.length === 0 ? (
            <p className="k-text-2">ما عندك التزام نشط. اضغط «أضف التزام».</p>
          ) : (
            <ul className="cm-list">
              {cheaper.map(({ c, best, ways, talk }) => {
                const hint = hintOf(c, state.items, pay, today);
                return (
                  <li key={c.id} className="cm-row" data-testid={`row-${c.id}`}>
                    <div className="cm-row-main">
                      <b>{c.name}</b>
                      <span>
                        {money(amountOf(c))} ريال، {everyLabel(c.every)}
                        {c.variable ? "، متوسط آخر 3 أشهر" : ""}
                      </span>
                      {c.next ? <span data-testid={`next-${c.id}`}>الدفعة الجاية {dateAr(c.next)}، {daysAr(daysBetween(today, c.next))}</span> : null}
                    </div>
                    <button type="button" className="cm-more" onClick={() => setMenu(c)} aria-label={`خيارات ${c.name}`} data-testid={`more-${c.id}`}>
                      <MoreVertical aria-hidden />
                    </button>
                    {best ? (
                      <button type="button" className="cm-deal" onClick={() => setAlts(c)} data-testid={`hint-${c.id}`}>
                        <span className="cm-deal-tag">أرخص</span>
                        <span className="cm-deal-words">
                          <b>{best.titleAr}</b>
                          <span>وفّر {money(Math.round(best.yearly as number))} ريال بالسنة</span>
                        </span>
                        <span className="cm-deal-go">
                          شوف البدائل <ChevronLeft aria-hidden />
                        </span>
                      </button>
                    ) : ways > 0 ? (
                      <button type="button" className="cm-deal cm-deal--talk" onClick={() => setWays(c)} data-testid={`ways-${c.id}`}>
                        <span className="cm-deal-tag">{talk ? "فاوض" : "خفّضه"}</span>
                        <span className="cm-deal-words">
                          <b>{talk ? "فيه مجال تفاوض على سعره" : "فيه طرق تدفع أقل"}</b>
                          <span>{talk ? "جهّزنا لك رسالة ترسلها أنت، ومعها المصدر الرسمي." : "من صفحة الجهة الرسمية نفسها."}</span>
                        </span>
                        <span className="cm-deal-go">
                          شوف الطرق <ChevronLeft aria-hidden />
                        </span>
                      </button>
                    ) : hint?.kind === "card" ? (
                      <p className="cm-hint" data-testid={`hint-${c.id}`}>
                        <span>{hint.textAr}</span>
                      </p>
                    ) : (
                      <p className="cm-none" data-testid={`none-${c.id}`}>
                        {c.ref ? "سعرك هو الأقل المنشور لهالخدمة الحين." : "كتبته بيدك، فما نقدر نقارن سعره. اختره من القائمة الجاهزة لو موجود."}
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          {off.length > 0 ? (
            <>
              <h2 className="k-section-title">غير نشط</h2>
              <ul className="cm-list" data-testid="commit-off">
                {off.map((c) => (
                  <li key={c.id} className="cm-row is-off" data-testid={`row-${c.id}`}>
                    <div className="cm-row-main">
                      <b>{c.name}</b>
                      <span>
                        {c.status === "paused" ? "موقوف مؤقتاً" : "ملغي"}، {money(amountOf(c))} ريال، {everyLabel(c.every)}
                      </span>
                    </div>
                    <button type="button" className="cm-more" onClick={() => setMenu(c)} aria-label={`خيارات ${c.name}`} data-testid={`more-${c.id}`}>
                      <MoreVertical aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </section>
      )}

      <p className="dy-device" data-testid="commit-device">
        {kept ? "التزاماتك محفوظة على جهازك هذا فقط، وما تنرسل لنا. لو مسحت بيانات المتصفح تروح." : "متصفحك ما سمح لنا نحفظ. التزاماتك بتروح لما تقفل الصفحة."}
      </p>

      <AddSheet
        open={adding}
        onOpenChange={setAdding}
        cards={cards}
        have={state.items}
        onAdd={(list, source) => {
          update({ ...state, items: [...state.items, ...list] });
          trackEvent("commit_add", { source, count: list.length });
        }}
      />

      <KSheet open={menu != null} onOpenChange={(v) => !v && setMenu(null)} title={menu?.name ?? ""}>
        {menu ? (
          <ul className="cm-menu" data-testid="commit-menu">
            <MenuItem icon={<Pencil aria-hidden />} label="تعديل" testId="menu-edit" onClick={() => (setEditing(menu), setMenu(null))} />
            {menu.status === "active" ? (
              <>
                <MenuItem icon={<CircleCheck aria-hidden />} label="علّمه مدفوع" testId="menu-paid" onClick={() => (askPaid(menu), setMenu(null))} />
                <MenuItem
                  icon={<CirclePause aria-hidden />}
                  label="إيقاف مؤقت"
                  testId="menu-pause"
                  onClick={() => {
                    change(menu.id, (c) => ({ ...c, status: "paused" }));
                    trackEvent("commit_pause");
                    setMenu(null);
                  }}
                />
                <MenuItem icon={<CircleX aria-hidden />} label="كيف ألغيه" testId="menu-cancel" onClick={() => (setCancelling(menu), setMenu(null))} />
                <MenuItem icon={<CalendarPlus aria-hidden />} label={menu.next ? "أضف للتقويم" : "أضف للتقويم (حدّد موعد الدفع أول)"} testId="menu-calendar" onClick={() => (toCalendar(menu), setMenu(null))} />
                {billOf(menu) && (billOf(menu)!.fixes.length > 0 || billOf(menu)!.id === "gym") ? <MenuItem icon={<TrendingDown aria-hidden />} label="طرق تدفع أقل" testId="menu-ways" onClick={() => (setWays(menu), setMenu(null))} /> : null}
              </>
            ) : (
              <MenuItem
                icon={<RotateCcw aria-hidden />}
                label="رجّعه نشط"
                testId="menu-restore"
                onClick={() => {
                  change(menu.id, (c) => ({ ...c, status: "active" }));
                  setMenu(null);
                }}
              />
            )}
          </ul>
        ) : null}
      </KSheet>

      <EditSheet
        item={editing}
        cards={cards}
        onClose={() => setEditing(null)}
        onSave={(c) => change(c.id, () => c)}
        onDelete={(c) => update({ ...state, items: state.items.filter((x) => x.id !== c.id), noFee: c.ref?.type === "card" ? [...state.noFee, c.ref.cardId] : state.noFee })}
      />

      <CancelSheet
        item={cancelling}
        onClose={() => setCancelling(null)}
        onCancelled={(c) => {
          change(c.id, (x) => ({ ...x, status: "cancelled" }));
          trackEvent("commit_cancel");
        }}
      />

      <AltSheet
        item={alts}
        all={state.items}
        today={today}
        onClose={() => setAlts(null)}
        onMove={(c, a) => {
          if (!a.apply) return;
          change(c.id, (x) => ({ ...x, ...a.apply, switched: x.switched + Math.max(0, a.yearly ?? 0) }));
          trackEvent("commit_switch");
        }}
      />

      <WaysSheet item={ways} today={today} onClose={() => setWays(null)} />

      <PaidSheet item={paying} onClose={() => setPaying(null)} onPaid={(c, amount) => paid(c, amount)} />
    </div>
  );
}

function MenuItem({ icon, label, onClick, testId }: { icon: React.ReactNode; label: string; onClick: () => void; testId: string }) {
  return (
    <li>
      <button type="button" className="cm-menu-item" onClick={onClick} data-testid={testId}>
        {icon}
        <span>{label}</span>
      </button>
    </li>
  );
}

// ------------------------------------------------------------------ adding

function AddSheet({ open, onOpenChange, cards, have, onAdd }: { open: boolean; onOpenChange: (v: boolean) => void; cards: FeeCard[]; have: Commitment[]; onAdd: (list: Commitment[], source: "list" | "manual") => void }) {
  const [mode, setMode] = useState<"list" | "manual">("list");
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState("mobile");
  const [added, setAdded] = useState<string[]>([]);
  const [draft, setDraft] = useState<Commitment>(() => blank({ name: "", amount: 0 }));
  const [amountText, setAmountText] = useState("");
  const [missing, setMissing] = useState(false);
  const list = useMemo(readyList, []);
  const groups = useMemo(() => [...new Map(list.map((r) => [r.group, r.groupAr])).entries()], [list]);

  useEffect(() => {
    if (!open) return;
    setMode("list");
    setQuery("");
    setGroup("mobile");
    setAdded([]);
    setDraft(blank({ name: "", amount: 0 }));
    setAmountText("");
    setMissing(false);
  }, [open]);

  const q = query.trim().toLowerCase();
  const shown = q.length >= 2 ? list.filter((r) => r.name.toLowerCase().includes(q) || r.brand.toLowerCase().includes(q)) : list.filter((r) => r.group === group);
  const isThere = (r: Ready) => added.includes(r.key) || have.some((c) => c.status === "active" && JSON.stringify(c.ref) === JSON.stringify(r.ref));

  const saveManual = () => {
    const amount = toAmount(amountText);
    if (!draft.name.trim() || amount == null) return setMissing(true);
    onAdd([{ ...draft, name: draft.name.trim(), amount, history: draft.variable ? [{ month: riyadhNow().slice(0, 7), amount }] : [] }], "manual");
    onOpenChange(false);
  };

  return (
    <KSheet
      open={open}
      onOpenChange={onOpenChange}
      title="أضف التزام"
      foot={
        mode === "manual" ? (
          <KButton block onClick={saveManual} testId="button-commit-save">
            أضف الالتزام
          </KButton>
        ) : (
          <KButton block variant={added.length > 0 ? "primary" : "secondary"} onClick={() => onOpenChange(false)} testId="button-commit-done">
            {added.length > 0 ? `تم (${added.length})` : "إغلاق"}
          </KButton>
        )
      }
    >
      <div className="k-chips k-chips--row dy-modes" role="radiogroup" aria-label="طريقة الإضافة">
        <KChip as="radio" chosen={mode === "list"} onClick={() => setMode("list")} testId="chip-add-list">
          من القائمة
        </KChip>
        <KChip as="radio" chosen={mode === "manual"} onClick={() => setMode("manual")} testId="chip-add-manual">
          يدوي
        </KChip>
      </div>
      {mode === "list" ? (
        <>
          <KSearch value={query} onChange={setQuery} placeholder="stc، Netflix، شاهد…" label="ابحث في القائمة" testId="input-ready-search" />
          {q.length < 2 ? (
            <div className="k-chips" role="radiogroup" aria-label="النوع">
              {groups.map(([key, label]) => (
                <KChip key={key} as="radio" chosen={group === key} onClick={() => setGroup(key)} testId={`chip-group-${key}`}>
                  {label}
                </KChip>
              ))}
            </div>
          ) : null}
          {shown.length === 0 ? <p className="k-text-2">ما لقيناه في القائمة. أضفه يدوي.</p> : null}
          <ul className="cm-list">
            {shown.map((r) => {
              const there = isThere(r);
              return (
                <li key={r.key}>
                  <button
                    type="button"
                    className={`cm-ready${there ? " is-added" : ""}`}
                    disabled={there}
                    onClick={() => {
                      onAdd([fromReady(r)], "list");
                      setAdded((a) => [...a, r.key]);
                    }}
                    data-testid={`ready-${r.key}`}
                  >
                    <span className="cm-ready-name">{r.name}</span>
                    <span className="cm-amount">
                      {r.from ? "من " : ""}
                      {money(r.price)} ريال بالشهر
                    </span>
                    {there ? <Check aria-hidden /> : <Plus aria-hidden />}
                    <span className="sr-only">{there ? "انضاف" : "أضفه"}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          <p className="dy-form-lead">الأسعار من صفحات الشركات نفسها. لو سعرك غير، عدّله بعد الإضافة.</p>
        </>
      ) : (
        <CommitFields draft={draft} amountText={amountText} onAmount={setAmountText} onChange={setDraft} cards={cards} missing={missing} quick />
      )}
    </KSheet>
  );
}

/** A commitment's fields: its name, amount, repeat, next payment, how it is paid, and when a trial or contract ends. */
function CommitFields({ draft, amountText, onAmount, onChange, cards, missing, quick = false }: { draft: Commitment; amountText: string; onAmount: (v: string) => void; onChange: (c: Commitment) => void; cards: FeeCard[]; missing: boolean; quick?: boolean }) {
  const nameBad = missing && !draft.name.trim();
  const amountBad = missing && toAmount(amountText) == null;
  const helper = /عامل|شغال|شغّال|سائق|سواق|خادم|مربي/.test(draft.name) || (draft.ref?.type === "bill" && draft.ref.bill === "help");
  return (
    <div className="dy-form">
      {quick ? (
        <div className="k-chips" role="group" aria-label="أسماء جاهزة">
          {QUICK_NAMES.map((n) => (
            <KChip key={n.name} chosen={draft.name === n.name} onClick={() => onChange({ ...draft, name: n.name, every: n.every ?? "month", variable: n.variable === true, ...(n.bill ? { ref: { type: "bill" as const, bill: n.bill } } : { ref: undefined }) })} testId={`chip-name-${n.name}`}>
              {n.name}
            </KChip>
          ))}
        </div>
      ) : null}
      <label className={`dy-field${nameBad ? " is-bad" : ""}`}>
        <span>الاسم</span>
        <span className="dy-input">
          <input value={draft.name} onChange={(e) => onChange({ ...draft, name: e.target.value })} placeholder="النادي، الإيجار، اشتراك…" maxLength={60} data-testid="input-commit-name" aria-invalid={nameBad} />
        </span>
        {nameBad ? <span className="dy-bad">اكتب الاسم</span> : null}
        {helper ? <span className="cm-note">المبلغ والموعد يكفون. لا تكتب اسم العاملة أو العامل ولا رقم الإقامة.</span> : null}
      </label>
      <label className={`dy-field${amountBad ? " is-bad" : ""}`}>
        <span>{draft.variable ? "مبلغ هذا الشهر" : "المبلغ"}</span>
        <span className="dy-input">
          <input inputMode="decimal" value={amountText} onChange={(e) => onAmount(e.target.value)} placeholder="0" data-testid="input-commit-amount" aria-invalid={amountBad} />
          <small>ريال</small>
        </span>
        {amountBad ? <span className="dy-bad">اكتب المبلغ</span> : null}
      </label>
      <div className="k-chips">
        <KChip chosen={draft.variable} onClick={() => onChange({ ...draft, variable: !draft.variable })} testId="chip-commit-variable">
          المبلغ يتغير كل شهر
        </KChip>
      </div>
      <div className="dy-field" role="group" aria-label="التكرار">
        <span>التكرار</span>
        <div className="k-chips">
          {EVERY.map((e) => (
            <KChip key={e.key} as="radio" chosen={draft.every === e.key} onClick={() => onChange({ ...draft, every: e.key as Every })} testId={`chip-every-${e.key}`}>
              {e.label}
            </KChip>
          ))}
        </div>
      </div>
      <label className="dy-field">
        <span>موعد الدفع الجاي (اختياري)</span>
        <span className="dy-input">
          <input type="date" value={draft.next ?? ""} onChange={(e) => onChange({ ...draft, next: /^\d{4}-\d{2}-\d{2}$/.test(e.target.value) ? e.target.value : null })} data-testid="input-commit-next" />
        </span>
      </label>
      <div className="dy-field" role="group" aria-label="طريقة الدفع">
        <span>طريقة الدفع</span>
        <div className="k-chips">
          {cards.map((c) => (
            <KChip key={c.id} as="radio" chosen={payCardId(draft.pay) === c.id} onClick={() => onChange({ ...draft, pay: `card:${c.id}` as PayBy })} testId={`chip-pay-card-${c.id}`}>
              {c.name}
            </KChip>
          ))}
          {PAY_WAYS.map((p) => (
            <KChip key={p.key} as="radio" chosen={draft.pay === p.key} onClick={() => onChange({ ...draft, pay: p.key })} testId={`chip-pay-${p.key}`}>
              {p.label}
            </KChip>
          ))}
        </div>
      </div>
      <label className="dy-field">
        <span>نهاية التجربة المجانية أو العقد (اختياري)</span>
        <span className="dy-input">
          <input type="date" value={draft.endsOn ?? ""} onChange={(e) => onChange({ ...draft, endsOn: /^\d{4}-\d{2}-\d{2}$/.test(e.target.value) ? e.target.value : null })} data-testid="input-commit-ends" />
        </span>
      </label>
    </div>
  );
}

function EditSheet({ item, cards, onClose, onSave, onDelete }: { item: Commitment | null; cards: FeeCard[]; onClose: () => void; onSave: (c: Commitment) => void; onDelete: (c: Commitment) => void }) {
  const [draft, setDraft] = useState<Commitment | null>(null);
  const [amountText, setAmountText] = useState("");
  const [missing, setMissing] = useState(false);
  const [sure, setSure] = useState(false);
  useEffect(() => {
    setDraft(item);
    setAmountText(item ? String(item.variable && item.history.length > 0 ? item.history[item.history.length - 1]!.amount : item.amount) : "");
    setMissing(false);
    setSure(false);
  }, [item]);
  if (!item || !draft) return null;
  const save = () => {
    const amount = toAmount(amountText);
    if (!draft.name.trim() || amount == null) return setMissing(true);
    const month = riyadhNow().slice(0, 7);
    onSave({ ...draft, name: draft.name.trim(), amount, history: draft.variable ? [...draft.history.filter((h) => h.month !== month), { month, amount }] : draft.history });
    onClose();
  };
  return (
    <KSheet
      open
      onOpenChange={(v) => !v && onClose()}
      title="عدّل الالتزام"
      foot={
        <>
          <KButton block onClick={save} testId="button-commit-save">
            احفظ التعديل
          </KButton>
          {sure ? (
            <KButton block variant="secondary" onClick={() => (onDelete(item), onClose())} testId="button-commit-delete-sure">
              متأكد؟ احذفه نهائياً
            </KButton>
          ) : (
            <KButton variant="link" onClick={() => setSure(true)} testId="button-commit-delete">
              احذف الالتزام
            </KButton>
          )}
        </>
      }
    >
      {draft.variable && draft.history.length > 0 ? (
        <p className="dy-form-lead">
          المتوسط المحسوب: <b>{money(amountOf(draft))} ريال</b> من آخر {Math.min(3, draft.history.length) === 1 ? "شهر" : Math.min(3, draft.history.length) === 2 ? "شهرين" : "3 أشهر"} أدخلتها.
        </p>
      ) : null}
      <CommitFields draft={draft} amountText={amountText} onAmount={setAmountText} onChange={setDraft} cards={cards} missing={missing} />
    </KSheet>
  );
}

/** A changing amount: what he paid this time, before the day moves on. */
function PaidSheet({ item, onClose, onPaid }: { item: Commitment | null; onClose: () => void; onPaid: (c: Commitment, amount: number) => void }) {
  const [text, setText] = useState("");
  const [bad, setBad] = useState(false);
  useEffect(() => {
    setText("");
    setBad(false);
  }, [item]);
  if (!item) return null;
  return (
    <KSheet
      open
      onOpenChange={(v) => !v && onClose()}
      title={`كم دفعت على ${item.name}؟`}
      foot={
        <KButton
          block
          onClick={() => {
            const amount = toAmount(text);
            if (amount == null) return setBad(true);
            onPaid(item, amount);
            onClose();
          }}
          testId="button-paid-save"
        >
          علّمه مدفوع
        </KButton>
      }
    >
      <label className={`dy-field${bad ? " is-bad" : ""}`}>
        <span>مبلغ هذي الدفعة</span>
        <span className="dy-input">
          <input inputMode="decimal" value={text} onChange={(e) => setText(e.target.value)} placeholder={String(amountOf(item))} data-testid="input-paid-amount" />
          <small>ريال</small>
        </span>
        {bad ? <span className="dy-bad">اكتب المبلغ</span> : null}
      </label>
    </KSheet>
  );
}

// ------------------------------------------------------------------ how to cancel

/**
 * The steps, never the act: we cancel nothing for him. A subscription bought through the phone's store is cancelled
 * in the phone, not at the service; those steps are Apple's and Google's own, read from their help pages on
 * 26 Nov 2026 and linked beside them. For a company whose own steps have not been read, the page says where the
 * cancelling is done and links the company, and gives no steps of its own making.
 */
const APPLE_HELP = "https://support.apple.com/en-us/118428";
const GOOGLE_HELP = "https://support.google.com/googleplay/answer/7018481";

function CancelSheet({ item, onClose, onCancelled }: { item: Commitment | null; onClose: () => void; onCancelled: (c: Commitment) => void }) {
  if (!item) return null;
  const brand = brandOfCommit(item);
  return (
    <KSheet
      open
      onOpenChange={(v) => !v && onClose()}
      title={`كيف ألغي ${item.name}`}
      foot={
        <div className="cm-did" data-testid="cancel-ask">
          <b>هل ألغيته؟</b>
          <KButton block onClick={() => (onCancelled(item), onClose())} testId="button-cancelled-yes">
            نعم، ألغيته
          </KButton>
          <KButton block variant="secondary" onClick={onClose} testId="button-cancelled-no">
            لسا
          </KButton>
        </div>
      }
    >
      {item.pay === "apple" ? (
        <>
          <p className="dy-form-lead">تدفعه عبر متجر أبل، فإلغاؤه من إعدادات الآيفون، مو من الخدمة نفسها:</p>
          <ol className="cm-steps" data-testid="cancel-steps">
            <li>افتح «الإعدادات» واضغط على اسمك.</li>
            <li>اضغط «الاشتراكات».</li>
            <li>اختر الاشتراك.</li>
            <li>اضغط «إلغاء الاشتراك». ممكن تحتاج تنزل تحت عشان تلقاه.</li>
          </ol>
          <p className="dy-form-lead">لو ما لقيت زر الإلغاء، فالاشتراك ملغي من قبل.</p>
          <Source href={APPLE_HELP} label="الخطوات من صفحة دعم أبل" />
        </>
      ) : item.pay === "google" ? (
        <>
          <p className="dy-form-lead">تدفعه عبر قوقل بلاي، فإلغاؤه من قوقل بلاي، مو من الخدمة نفسها:</p>
          <ol className="cm-steps" data-testid="cancel-steps">
            <li>افتح صفحة «الاشتراكات» في قوقل بلاي.</li>
            <li>اختر الاشتراك.</li>
            <li>اضغط «إلغاء الاشتراك».</li>
            <li>كمّل اللي يطلع لك على الشاشة.</li>
          </ol>
          <p className="dy-form-lead">حذف التطبيق من الجوال ما يلغي الاشتراك.</p>
          <Source href={GOOGLE_HELP} label="الخطوات من صفحة مساعدة قوقل بلاي" />
        </>
      ) : item.ref?.type === "card" ? (
        <p className="dy-form-lead" data-testid="cancel-steps">
          رسوم البطاقة تتوقف لما تلغي البطاقة نفسها من بنكها.
        </p>
      ) : brand ? (
        <>
          <p className="dy-form-lead" data-testid="cancel-steps">
            الإلغاء من حسابك عند {brand.nameAr}، من موقعهم أو تطبيقهم. خطواتهم ما قرأناها من صفحتهم بعد، فما نكتب لك خطوات من عندنا.
          </p>
          <Source href={brand.source} label={`صفحة ${brand.nameAr}`} />
          <p className="dy-form-lead">لو اشتركت من داخل التطبيق على الجوال، غيّر «طريقة الدفع» في التعديل إلى متجر أبل أو قوقل بلاي، ونوريك خطواته.</p>
        </>
      ) : (
        <p className="dy-form-lead" data-testid="cancel-steps">
          الإلغاء يكون مع الجهة نفسها. لو اشتركت من داخل تطبيق على الجوال، غيّر «طريقة الدفع» في التعديل إلى متجر أبل أو قوقل بلاي، ونوريك خطواته.
        </p>
      )}
    </KSheet>
  );
}

function Source({ href, label }: { href: string; label: string }) {
  if (!href) return null;
  return (
    <a className="k k-link" href={href} target="_blank" rel="noopener noreferrer">
      {label}
      <ExternalLink aria-hidden />
    </a>
  );
}

// ------------------------------------------------------------------ cheaper alternatives, and the ways down

function AltSheet({ item, all, today, onClose, onMove }: { item: Commitment | null; all: Commitment[]; today: string; onClose: () => void; onMove: (c: Commitment, a: Alternative) => void }) {
  const list = useMemo(() => (item ? alternativesOf(item, all, today) : []), [item, all, today]);
  if (!item) return null;
  const readOn = readOnOf(item);
  return (
    <KSheet open onOpenChange={(v) => !v && onClose()} title={`بدائل أرخص: ${item.name}`} line={`تدفع الحين ${money(Math.round(yearlyOf(item)))} ريال بالسنة.`}>
      <ul className="cm-list" data-testid="alt-list">
        {list.map((a) => (
          <li key={a.key} className="cm-alt">
            <b>{a.titleAr}</b>
            <p>{a.lineAr}</p>
            {a.yearly != null && a.yearly >= 1 ? <p className="cm-alt-save">وفّر {money(Math.round(a.yearly))} ريال بالسنة</p> : null}
            <Source href={a.source} label="السعر من صفحة الشركة" />
            {a.apply ? (
              <KButton size="row" variant="secondary" onClick={() => (onMove(item, a), onClose())} testId={`button-move-${a.key}`}>
                بدّلت لها
              </KButton>
            ) : null}
          </li>
        ))}
      </ul>
      {readOn ? <p className="dy-form-lead">الأسعار مقروءة من صفحات الشركات يوم {formatDate(readOn)}، وتتغير. تأكد من السعر قبل تبدّل.</p> : null}
    </KSheet>
  );
}

/** What «خفّض فواتيرك» knew about bringing a home bill down, each way from the official body's own page. */
function WaysSheet({ item, today, onClose }: { item: Commitment | null; today: string; onClose: () => void }) {
  const [breaker, setBreaker] = useState<string>(POWER.breakers[0].id);
  const [copied, setCopied] = useState<string | null>(null);
  if (!item) return null;
  const bill = billOf(item);
  if (!bill) return null;
  return (
    <KSheet open onOpenChange={(v) => !v && onClose()} title={`طرق تدفع أقل: ${item.name}`}>
      <ul className="cm-list" data-testid="ways-list">
        {bill.fixes.map((f) => (
          <li key={f.id} className="cm-alt">
            <b>{f.titleAr}</b>
            <p>{f.lineAr}</p>
            {f.copyAr ? (
              <KButton
                size="row"
                variant="secondary"
                onClick={() => {
                  navigator.clipboard?.writeText(f.copyAr as string).then(
                    () => setCopied(f.id),
                    () => setCopied(null),
                  );
                }}
              >
                {copied === f.id ? "انتسخت الرسالة" : "انسخ الرسالة الجاهزة"}
              </KButton>
            ) : null}
            {f.link ? <Source href={f.link.url} label={f.link.labelAr} /> : null}
            <Source href={f.source.url} label={f.source.nameAr} />
          </li>
        ))}
      </ul>
      {bill.id === "power" ? <PowerNext amount={amountOf(item)} breaker={breaker} onBreaker={setBreaker} /> : null}
      {bill.id === "gym" ? <GymCardOffers today={today} /> : null}
    </KSheet>
  );
}
