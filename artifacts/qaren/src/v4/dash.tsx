import { useMemo, type CSSProperties } from "react";
import { Link } from "wouter";
import { Check, ChevronLeft } from "lucide-react";
import { useListCards } from "@workspace/api-client-react";
import { lostOf, useValues } from "@/components/rp/purchase-values";
import { useHoldings } from "@/components/rp/wallet-phone";
import { V4App, V4_START } from "@/v4/chrome";
import { BrandSign, signOf } from "@/v4/alt";
import { BANK_SHORT_AR } from "@/lib/card-names";
import { BILL_TYPES } from "@/lib/subs-catalog";
import { activeFirst, alternativesOf, amountOf, dateAr, everyLabel, loadCommit, upcoming, type Commitment } from "@/lib/commitments";
import { MONTHS_AR, catLabel, loadDaily, moneyAr, riyadhNow } from "@/lib/daily";
import { boardOf } from "@/lib/money-manager";
import { WALLET_CATS, effectiveTotal, loadAsked, loadChoice } from "@/lib/my-wallet";
import { operatorOf, talkOf } from "@/lib/negotiate";
import { shortCardName } from "@/lib/offer-words";
import { usePageMeta } from "@/lib/page-meta";
import { cardsBack } from "@/lib/statement-pitch";
import { wholeRiyals } from "@/lib/subs-catalog";
import { CardFace, CatTile, catLook } from "@/v4/look";
import "@/v4/v4.css";

/**
 * V4 «لوحتي», 6 Dec 2026. The owner, after comparing the site with Rocket Money (12:51: «تصميم … نفسهم بالضبط بالاضافة
 * الى اشياءنا المميزه», 12:55 «بيكون عندنا ادارة الصرف», 12:57 «حلو طبقها و ضيف قسم اضافي خليه ادارة المصروفات»): the
 * order of the design he approved (canvas «ريال+ لوحتي: بأسلوب Rocket Money»), in the site's own look:
 *  1. «ترجّع لك كل شهر»: one figure, in three parts that add up to it: a card we suggest (the engine's suggested wallet
 *     over his own, lib/statement-pitch.ts cardsBack), the right card of his own on each purchase (the engine's value of
 *     his statement month's purchases, /api/purchase-values: what he lost paying with a card that returns less than
 *     another of his), and the published prices that keep him money on his commitments. The month is the year over
 *     twelve, never rounded up. What he already moved to a cheaper price is said under it.
 *  2. «صرف <month>»: his statement month (lib/money-manager.ts boardOf), never today's month when it holds nothing, set
 *     against the month before when both are whole (compareOf). The budget by kind lives on «المصروفات» (v4/spending.tsx).
 *  3. «يتجدد قريب»: the next three payments, each marked when a cheaper price or a talk is there.
 *  4. «اشتراكاتك»: each commitment with what it keeps him and the one step for it.
 *  5. «بطاقاتك»: where to pay with each of his cards (the engine's guide), and the card we suggest adding.
 *  6. «آخر عملياتك»: his latest purchases, each with the engine's word on it.
 * Before 6 Dec this page held twelve blocks, half of them empty in a month with no purchases yet (the owner, 12:30:
 * «صفحة ادارة المصروفات مره مو مرتبه و حوسه»).
 */
const css = (vars: Record<string, string | number>) => vars as CSSProperties;
const num = (n: number): string => Math.round(n).toLocaleString("en-US");
const two = (n: number): string => n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dayAr = (iso: string): string => `${Number(iso.slice(8, 10))} ${MONTHS_AR[Number(iso.slice(5, 7)) - 1]}`;
const SUBS_SHOWN = 6;
const RECENT = 4;
const KINDS = 4;
/** «بعد 3 أيام», «بعد 12 يوم»: the count's own word. */
const inDaysAr = (n: number): string => (n <= 0 ? "اليوم" : n === 1 ? "بكرة" : n === 2 ? "بعد يومين" : n <= 10 ? `بعد ${n} أيام` : `بعد ${n} يوم`);
/** The engine's kind of spending in the words the cards page and the spend use («أونلاين وتوصيل», «باقي مصاريفك»). */
const kindAr = (key: string, fallback: string): string => WALLET_CATS.find((k) => k.key === key)?.label ?? (key === "other" ? catLabel("other") : fallback);
/** A purchase's value shown only from a riyal: under that it is noise. */
const SHOW_FROM = 1;
/** A charge through a store that he has not named («اشتراك عبر آبل»). */
const UNNAMED = /^اشتراك (?:ثاني |ثالث )?عبر (?:آبل|قوقل)$/;

/** Rent, bills that cannot be brought down, insurance and instalments: followed on «الاشتراكات», never offered a step here. */
const FIXED = /تأمين|تامين|insurance|قسط|اقساط|أقساط|تقسيط|installment|instalment|تمويل|قرض|loan|tabby|tamara|تابي|تمارا|إيجار|ايجار|rent|كهرباء|مياه|water|electric/i;
/** A bill (his phone line, the house): it is due, it does not renew. */
const billLike = (c: Commitment): boolean => fixedOf(c) || c.ref?.type === "mobile" || operatorOf({ ref: c.ref, name: c.name }) != null;
const fixedOf = (c: Commitment): boolean => (c.ref?.type === "bill" && !!BILL_TYPES.find((b) => b.id === (c.ref as { bill: string }).bill)?.followOnly) || FIXED.test(c.name) || c.left != null || c.ref?.type === "card";

type Save = { yearly: number; line: string; act: string; href: string; done?: boolean };

export default function V4Dash() {
  usePageMeta({ title: "لوحتي", description: "كم ترجّع كل شهر، وصرفك، واشتراكاتك، ووين تدفع بكل بطاقة.", noindex: true });
  const wallet = useMemo(loadChoice, []);
  const asked = useMemo(loadAsked, []);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const commits = useMemo(() => loadCommit().items, []);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const daily = useMemo(loadDaily, []);
  const today = riyadhNow().slice(0, 10);
  const { data: catalogue = [] } = useListCards({ limit: 250 });
  const byId = useMemo(() => new Map(catalogue.map((c) => [c.id, c])), [catalogue]);
  const cardName = (id: number): string => { const c = byId.get(id); return c ? shortCardName(c.nameAr, c.bank?.slug) : "بطاقة"; };
  // On a purchase, the bank says which card, unless he holds two of one bank (the critic: the full name took two lines).
  const payName = (id: number): string => {
    const bank = byId.get(id)?.bank?.slug;
    const short = bank ? BANK_SHORT_AR[bank] : undefined;
    return short && wallet.ids.filter((x) => byId.get(x)?.bank?.slug === bank).length <= 1 ? short : cardName(id);
  };
  const { reply } = useHoldings(asked ? wallet.ids : [], effectiveTotal(wallet), wallet.amounts, wallet.pref, false, asked, wallet.compare === "islamic", wallet.cards === "own");

  // What each commitment keeps him: a cheaper published price, else what a talk is sure to keep (the price he can move to).
  const saves = useMemo(() => new Map(activeFirst(commits).flatMap((c): [string, Save][] => {
    if (c.switched > 0) return [[c.id, { yearly: wholeRiyals(c.switched), line: "نقلته لسعر أرخص، ومحسوب لك من يومها.", act: "تم", href: "/v4/subscriptions", done: true }]];
    const best = alternativesOf(c, commits, today).find((a) => a.yearly != null && a.yearly >= 1);
    if (best) return [[c.id, { yearly: wholeRiyals(best.yearly ?? 0), line: best.lineAr, act: "شوف البديل", href: `/v4/subscriptions?alt=${encodeURIComponent(c.id)}` }]];
    const talk = talkOf(c, commits, today);
    if (!talk) return [];
    // A talk with no published price to move to (his need not said yet) keeps no figure: it is still the way to ask.
    const yearly = wholeRiyals(talk.sure ?? 0);
    return [[c.id, { yearly, line: yearly >= 1 ? "رسالة جاهزة ترسلها، ولو رفضوا فيه سعر منشور أرخص." : "رسالة جاهزة ترسلها لهم تطلب سعر أقل.", act: "فاوض", href: `/v4/subscriptions?talk=${encodeURIComponent(c.id)}` }]];
  })), [commits, today]);
  const subsYearly = [...saves.values()].filter((s) => !s.done).reduce((t, s) => t + s.yearly, 0);
  const movedYearly = [...saves.values()].filter((s) => s.done).reduce((t, s) => t + s.yearly, 0);

  // His statement month: what it came to, by kind, and each purchase's value on his own cards.
  const board = useMemo(() => boardOf({ txs: daily.txs, startDay: daily.startDay, today, commitments: commits }), [daily, today, commits]);
  const values = useValues(board.txs, wallet.ids, daily.startDay);
  const misuse = lostOf(board.txs, values).total;

  const cards = cardsBack(reply, wallet.ids.length);
  const parts = [
    { key: "own", label: "ادفع ببطاقتك الصح من بطاقاتك", monthly: misuse, c: "var(--v4-own)", to: "/v4/spending?focus=lost", how: `اللي ضاع في مشترياتك في ${board.month?.short ?? "شهر الكشف"} لأنك دفعت ببطاقة ترجع أقل من غيرها عندك.` },
    { key: "cards", label: (reply?.suggested?.added?.length ?? 0) > 1 ? "نقترح بطاقات ترجع أكثر" : cards?.over ? "نقترح بطاقة ترجع أكثر" : "نقترح بطاقة تناسب صرفك", monthly: (cards?.yearly ?? 0) / 12, c: "var(--v4-sky)", to: "#v4d-cards-title", how: `المحفظة المقترحة ترجع ${num(cards?.yearly ?? 0)} ر.س بالسنة زيادة على محفظتك، حسب شروط البنك.` },
    { key: "subs", label: "اشتراكات والتزامات فيها أرخص", monthly: subsYearly / 12, c: "var(--v4-amber)", to: "#v4d-subs-title", how: `بدائل أرخص أو اشتراك مكرر: ${num(subsYearly)} ر.س بالسنة.` },
  ].filter((p) => p.monthly >= 1);
  const monthly = Math.floor(parts.reduce((t, p) => t + p.monthly, 0));

  const kinds = (board.analysis?.kinds ?? []).slice(0, KINDS);
  const kindTop = Math.max(1, ...kinds.map((k) => k.sum));
  const monthName = board.month?.short ?? MONTHS_AR[Number(today.slice(5, 7)) - 1]!;
  const cmp = board.compare;

  const next = useMemo(() => upcoming(commits, today, 30).filter((r) => r.kind === "payment").slice(0, 3), [commits, today]);
  const subs = useMemo(() => {
    const live = activeFirst(commits);
    return [...live.filter((c) => saves.has(c.id)), ...live.filter((c) => !saves.has(c.id) && !fixedOf(c))].slice(0, SUBS_SHOWN);
  }, [commits, saves]);

  const guide = reply?.holdings?.guide ?? [];
  // 6 Dec 2026 (the owner: «بطاقاتك كم ترجع لك في لوحتي مختلف عن الأرقام الموجودة في صفحة بطاقاتي»): every card
  // figure here is the cards page's own (v4/cards.tsx), in its unit, a year: his wallet's return (holdings.net), each
  // card's (its net in that wallet), the suggested wallet's and the difference (suggested.gap). A suggested card is
  // shown with its net in the suggested wallet, as that page lists it, never with the engine's `gain`.
  const held = (reply?.holdings?.cards ?? []).filter((c) => wallet.ids.includes(c.cardId)).map((c) => ({
    id: c.cardId,
    net: c.priced ? c.net : null,
    uses: guide.filter((g) => g.cardId === c.cardId && g.monthly > 0).sort((a, b) => b.monthly - a.monthly).map((g) => kindAr(g.category, g.categoryAr)),
  }));
  const sw = reply?.suggested?.holdings ?? null;
  // The engine's Arabic names of kinds («البنزين», «التسوّق أونلاين») in the words of the rest of the site.
  const kindWords = new Map(guide.map((g) => [g.categoryAr, kindAr(g.category, g.categoryAr)]));
  const added = (reply?.suggested?.added ?? []).map((a) => {
    const c = sw?.cards.find((x) => x.cardId === a.cardId);
    return { ...a, categoriesAr: a.categoriesAr.map((w) => kindWords.get(w) ?? w), net: c && c.priced ? c.net : null };
  });
  const heldNet = reply?.holdings?.net ?? null;
  const bestNet = reply?.suggested?.net ?? null;
  const gapYear = cards?.yearly ?? 0;
  const recent = useMemo(() => [...board.txs].filter((t) => t.amount > 0).sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, RECENT), [board.txs]);

  const nothing = !asked && commits.length === 0 && daily.txs.length === 0 && !daily.set;
  const tagOf = (c: Commitment): { text: string; cls: string } | null => {
    const s = saves.get(c.id);
    if (!s || s.done) return null;
    return s.act === "فاوض" ? { text: "فاوضهم", cls: "v4d-tag--talk" } : { text: "فيه أرخص", cls: "v4d-tag--alt" };
  };

  return (
    <V4App current="dashboard" title="لوحتي" testId="v4-dash">
      {nothing ? (
        <div className="v4-mod v4-empty" data-testid="v4-dash-empty">
          <h1 className="v4-title">لوحتك فاضية للحين</h1>
          <p className="v4-dek">ابدأ بكشف حسابك: نقرأ صرفك والتزاماتك، ونحسب لك كم ترجّع كل شهر.</p>
          <Link href={V4_START} className="v4-btn" data-testid="v4-dash-link-start">ابدأ بكشف حسابك</Link>
        </div>
      ) : (
        <div className="v4d" data-testid="v4-dash-board">
          <section className="v4d-back v4-on-ink" data-testid="v4-dash-lost" aria-labelledby="v4d-back-title">
            <div className="v4d-back-top">
              <div>
                <h1 id="v4d-back-title" className="v4-label">تقدر ترجّع كل شهر{board.month ? `، من كشف ${board.month.short}` : ""}</h1>
                <p className="v4d-back-sum"><b className="v4-num">{num(monthly)}</b><span className="v4-unit">ر.س</span></p>
              </div>
              {monthly >= 1 && <span className="v4d-pill" data-testid="v4-dash-lost-year"><span className="v4-num">{num(monthly * 12)}</span> ر.س بالسنة</span>}
            </div>
            {parts.length > 0 ? (
              <>
                <div className="v4d-split" aria-hidden>{parts.map((p) => <i key={p.key} style={css({ "--c": p.c, "--f": p.monthly })} />)}</div>
                <ul className="v4d-parts">
                  {/* Each part is a way into what makes it (the critic, round 3: the page's headline had no door). */}
                  {parts.map((p) => (
                    <li key={p.key} data-testid={`v4-dash-part-${p.key}`}>
                      <a href={p.to} onClick={(e) => { if (!p.to.startsWith("#")) return; e.preventDefault(); document.querySelector(p.to)?.scrollIntoView({ behavior: "smooth", block: "start" }); }}>
                        <i style={css({ "--c": p.c })} aria-hidden /><span>{p.label}</span><b><span className="v4-num">+{num(p.monthly)}</span> ر.س</b><ChevronLeft aria-hidden />
                      </a>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="v4-small" data-testid="v4-dash-lost-none">{asked || commits.length > 0 ? "ما لقينا شي ترجّعه على صرفك والتزاماتك الحين." : "جاوب عن صرفك أو أضف التزاماتك ونحسبه لك."}</p>
            )}
            {/* What he has already done counts: the riyals he keeps since he moved to a cheaper price. */}
            {movedYearly >= 1 && <p className="v4d-back-moved" data-testid="v4-dash-moved">رجّعت لك <b className="v4-num v4-gain">{num(movedYearly)}</b> ر.س بالسنة من اللي نقلته لأسعار أرخص</p>}
            {parts.length > 0 && (
              // «كيف حسبناها؟» opens here: one line under each part's name, its numbers said once (the critic, round 2).
              <details className="v4-saveparts v4d-how" data-testid="v4-dash-link-method">
                <summary>كيف حسبناها؟</summary>
                <ul>
                  {parts.map((p) => <li key={p.key}><span><b>{p.label}:</b> {p.how}</span></li>)}
                </ul>
              </details>
            )}
          </section>

          <section className="v4-mod v4d-box" data-testid="v4-dash-trend" aria-labelledby="v4d-spend-title">
            <div className="v4d-head"><h2 id="v4d-spend-title" className="v4-h3">صرف {monthName}</h2><Link href="/v4/spending" className="v4d-link" data-testid="v4-dash-link-spending">المصروفات</Link></div>
            {board.analysis && kinds.length > 0 ? (
              <>
                <p className="v4d-spend-sum">
                  <b className="v4-num">{num(board.analysis.total)}</b><span className="v4-unit">ر.س مشتريات</span>
                  {cmp && Math.abs(cmp.by) >= 1 && <span className={`v4-tag ${cmp.by < 0 ? "" : "v4-tag--lost"}`} data-testid="v4-dash-spend-compare">{`${cmp.by < 0 ? "أقل" : "أكثر"} من ${cmp.before} بـ${num(Math.abs(cmp.by))}\u00a0ر.س`}</span>}
                </p>
                <ul className="v4d-kinds">
                  {kinds.map((k) => (
                    <li key={k.key}>
                      <p><span><CatTile cat={k.key} size={28} />{catLabel(k.key)}{cmp?.kind?.key === k.key && cmp.kind.by >= 1 && <span className="v4-tag v4-tag--lost">+{num(cmp.kind.by)} عن {cmp.before}</span>}</span><b><span className="v4-num">{num(k.sum)}</span> ر.س</b></p>
                      <span className="v4-track" aria-hidden><i style={css({ "--w": `${(k.sum / kindTop) * 100}%`, "--c": catLook(k.key).c })} /></span>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="v4-small">يطلع هنا صرفك لما ترفع كشف حسابك أو تضيف مصروف.</p>
            )}
          </section>

          {next.length > 0 && (
            <section className="v4d-soon" data-testid="v4-dash-next" aria-labelledby="v4d-soon-title">
              <div className="v4d-head"><h2 id="v4d-soon-title" className="v4-h3">قريب تدفعه</h2><Link href="/v4/subscriptions" className="v4d-link">الكل</Link></div>
              <ul>
                {next.map((r) => {
                  const tag = tagOf(r.item);
                  return (
                    <li key={r.key}>
                      <Link href={saves.get(r.item.id)?.href ?? `/v4/subscriptions?${UNNAMED.test(r.item.name) ? "edit" : "open"}=${encodeURIComponent(r.item.id)}`} className={`v4-mod v4d-soon-card${tag ? " v4d-soon--flag" : ""}`}>
                        <BrandSign sign={signOf(r.item.ref, undefined, r.item.name)} name={r.item.name} size={36} />
                        {/* Its name under its mark: a letter alone said nothing (the owner, 6 Dec: «اشياء مجهوله»). */}
                        <b className="v4d-soon-name">{r.item.name}</b>
                        <span className="v4-small">{inDaysAr(r.daysLeft)}</span>
                        <b><span className="v4-num">{num(amountOf(r.item))}</span> ر.س</b>
                        {r.item.variable && <span className="v4-small">تقريباً</span>}
                        {UNNAMED.test(r.item.name) && <span className="v4d-name-it">سمّه</span>}
                        {tag && <span className={`v4d-tag ${tag.cls}`}>{tag.text}</span>}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          <section className="v4-mod v4d-list" data-testid="v4-dash-plan" aria-labelledby="v4d-subs-title">
            <div className="v4d-head"><h2 id="v4d-subs-title" className="v4-h3">{subs.some(billLike) ? "اشتراكاتك والجوال" : "اشتراكاتك"}</h2><Link href="/v4/subscriptions" className="v4d-link">الكل</Link></div>
            {subs.length === 0 ? (
              <p className="v4-small" data-testid="v4-dash-plan-none">ما أضفت اشتراكات بعد. <Link href="/v4/subscriptions" className="v4d-link">أضف اشتراك</Link></p>
            ) : (
              <ul>
                {subs.map((c) => {
                  const s = saves.get(c.id);
                  return (
                    <li key={c.id} data-testid={`v4-dash-step-${c.id}`} data-done={s?.done ? "1" : undefined}>
                      <div className="v4d-sub">
                        <BrandSign sign={signOf(c.ref, undefined, c.name)} name={c.name} size={44} />
                        <span className="v4-row-main"><b>{c.name}</b>{UNNAMED.test(c.name)
                          ? <Link href={`/v4/subscriptions?edit=${encodeURIComponent(c.id)}`} className="v4d-name-it">ما عرفنا وش هو · سمّه</Link>
                          : <span className="v4-small">{everyLabel(c.every)}{c.next ? ` · ${billLike(c) ? "تستحق" : "يتجدد"} ${dayAr(c.next)}` : ""}</span>}</span>
                        <span className="v4d-cards-net"><b className="v4-num">{num(c.amount)}</b><span className="v4-small">ر.س</span>{c.variable && <span className="v4-small">تقريباً</span>}</span>
                      </div>
                      {s && (
                        <div className={`v4d-save${s.done ? " v4d-save--done" : s.act === "فاوض" ? " v4d-save--talk" : ""}`}>
                          <span className="v4d-save-text">
                            {s.yearly >= 1 && <b>{s.done && <Check aria-hidden />}توفّر <span className="v4-num">{num(s.yearly)}</span> ر.س بالسنة{!/بالشهر/.test(s.line) && <span className="v4d-save-month">، يعني <span className="v4-num">{Math.floor(s.yearly / 12).toLocaleString("en-US")}</span> ر.س بالشهر</span>}</b>}
                            <span>{s.line}</span>
                          </span>
                          {s.done ? <span className="v4-tag">تم</span> : <Link href={s.href} className="v4-btn v4d-act" data-testid={`v4-dash-act-${c.id}`}>{s.act}</Link>}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="v4-mod v4d-box" data-testid="v4-dash-cards" aria-labelledby="v4d-cards-title">
            <div className="v4d-head"><h2 id="v4d-cards-title" className="v4-h3">بطاقاتك: وين تدفع بكل وحدة</h2><Link href="/v4/cards" className="v4d-link">البطاقات</Link></div>
            {held.length === 0 && added.length === 0 ? (
              <p className="v4-small">اختر بطاقاتك ونقول لك وين تدفع بكل وحدة. <Link href="/v4/cards" className="v4d-link">اختر بطاقاتك</Link></p>
            ) : (
              <>
              {heldNet != null && (
                <p className="v4d-cards-sum" data-testid="v4-dash-cards-sum">
                  محفظتك ترجع لك <b className="v4-num">{num(heldNet)}</b> ر.س بالسنة
                  {bestNet != null && gapYear >= 1 && <>، والمقترحة <b className="v4-num">{num(bestNet)}</b> ر.س: الفرق <b className="v4-num v4-gain">{num(gapYear)}</b> ر.س بالسنة، يعني <span className="v4-num">{num(gapYear / 12)}</span> ر.س بالشهر</>}
                </p>
              )}
              <ul className="v4d-cards">
                {held.map((h) => (
                  <li key={h.id}>
                    <CardFace card={byId.get(h.id)} />
                    <span className="v4-row-main"><b>{cardName(h.id)}</b><span className="v4-small">{h.uses.length ? `ادفع فيها: ${h.uses.slice(0, 3).join("، ")}` : "بدون دور على صرفك"}</span></span>
                    {h.net != null && <span className="v4d-cards-net"><b className="v4-num">{h.net >= 0 ? "+" : "−"}{num(Math.abs(h.net))}</b><span className="v4-small">ر.س بالسنة</span></span>}
                  </li>
                ))}
                {added.slice(0, 2).map((a) => (
                  <li key={`add-${a.cardId}`} className="v4d-cards-add" data-testid="v4-dash-step-cards">
                    <CardFace card={byId.get(a.cardId)} />
                    <span className="v4-row-main">
                      <b>نقترح تضيف: {cardName(a.cardId)}</b>
                      <span className="v4-small">{a.categoriesAr.length ? `ادفع فيها: ${a.categoriesAr.slice(0, 2).join("، ")}` : "حسب صرفك"}</span>
                      {/* What it adds to his wallet (the critic: its own net beside «الفرق» read as a bigger gain). */}
                      {(added.length === 1 ? gapYear : a.gain) >= 1 && <span className="v4d-add-sum"><b className="v4-num v4-gain">+{num(added.length === 1 ? gapYear : a.gain)}</b> ر.س لمحفظتك بالسنة · حسب شروط البنك</span>}
                      <Link href={byId.get(a.cardId)?.slug ? `/cards/${byId.get(a.cardId)!.slug}` : "/v4/cards"} className="v4-btn v4d-act" data-testid={`v4-dash-add-${a.cardId}`}>شوف البطاقة</Link>
                    </span>
                  </li>
                ))}
              </ul>
              </>
            )}
          </section>

          {recent.length > 0 && (
            <section className="v4-mod v4d-list" data-testid="v4-dash-recent" aria-labelledby="v4d-tx-title">
              <div className="v4d-head"><h2 id="v4d-tx-title" className="v4-h3">آخر عملياتك</h2><Link href="/v4/spending" className="v4d-link">الكل</Link></div>
              <ul>
                {recent.map((t) => {
                  const v = values[t.id];
                  return (
                    <li key={t.id} className="v4d-tx" data-testid={`v4-dash-op-${t.id}`}>
                      <CatTile cat={t.cat} size={40} />
                      <span className="v4-row-main"><b>{t.merchant || "عملية"}</b><span className="v4-small">{t.cardId != null ? payName(t.cardId) : t.debit ? "مدى" : "بدون بطاقة"} · {dayAr(t.at)}</span></span>
                      <span className="v4d-tx-sum">
                        <b><span className="v4-num">{two(t.amount)}</span> ر.س</b>
                        {v?.lostSar != null && v.lostSar >= SHOW_FROM && v.best
                          ? <span className="v4-tag v4d-tag--talk">{`ب${BANK_SHORT_AR[byId.get(v.best.cardId)?.bank?.slug ?? ""] ?? "بطاقتك الثانية"} ترجع ${moneyAr(v.lostSar)}\u00a0ر.س أكثر`}</span>
                          : v?.paid?.sar != null && v.paid.sar > 0 ? <span className="v4-tag">البطاقة الصح</span> : null}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </div>
      )}
    </V4App>
  );
}
