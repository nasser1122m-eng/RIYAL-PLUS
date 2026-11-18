import { ShopTabs } from "@/pages/shops";
import { useEffect, useMemo, useState } from "react";
import { Search } from "lucide-react";
import { PageBand } from "@/components/rp/shell";
import { OfferTile, riyadhToday, useHeldCards, usePublicOffers } from "@/components/rp/offer-tile";
import { trackEvent } from "@/lib/analytics";
import { formatDate } from "@/lib/format";
import { OFFER_CATEGORY_AR, foldName, offersAr, type OfferCategory } from "@/lib/my-wallet";
import { usePageMeta } from "@/lib/page-meta";
import "@/components/rp/my-wallet.css";
import "@/components/rp/bank-offers.css";

const FIRST = 24;
const MORE = 24;
const KINDS = Object.keys(OFFER_CATEGORY_AR) as OfferCategory[];

/** The bank asked for in the link (`/offers?bank=sab`, from a card page), when there is one. */
function bankFromLink(): string | null {
  if (typeof window === "undefined") return null;
  return new URLSearchParams(window.location.search).get("bank");
}
function kindFromLink(): OfferCategory | null {
  if (typeof window === "undefined") return null;
  const k = new URLSearchParams(window.location.search).get("kind");
  return k && k in OFFER_CATEGORY_AR ? (k as OfferCategory) : null;
}

/**
 * «عروض البطاقات» (/offers), open to everyone since 15 Nov 2026: every live offer the banks publish on their cards,
 * read from each bank's offers page. Filter by bank and kind, search by shop, soonest last day first. Nothing is
 * copied from the terms; each tile opens the offer's own page at the bank.
 */
export default function BankOffersPage() {
  usePageMeta({
    title: "عروض البطاقات الائتمانية في السعودية",
    description: "كل عروض البنوك السعودية على بطاقاتها الائتمانية بمكان واحد: الخصم، المتجر، البطاقات، وآخر يوم، مع رابط صفحة العرض عند البنك.",
  });
  const reply = usePublicOffers();
  const [bank, setBank] = useState<string | null>(bankFromLink);
  const [kind, setKind] = useState<OfferCategory | null>(kindFromLink);
  // The bank and the kind he chose stay in the address, so a reload or a shared link opens the same list.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (bank) params.set("bank", bank);
    else params.delete("bank");
    if (kind) params.set("kind", kind);
    else params.delete("kind");
    const next = `${window.location.pathname}${params.toString() ? `?${params}` : ""}`;
    if (next !== `${window.location.pathname}${window.location.search}`) window.history.replaceState(window.history.state, "", next);
  }, [bank, kind]);
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState(FIRST);
  const today = useMemo(riyadhToday, []);
  // 18 Nov 2026 (release A2): an offer names the visitor's own card when it covers one.
  const held = useHeldCards();

  const offers = reply?.offers ?? [];
  const sources = reply?.sources ?? [];
  const bankName = useMemo(() => new Map(sources.map((s) => [s.bankSlug, s.bankNameAr])), [sources]);
  const q = foldName(query);
  const inBank = offers.filter((o) => bank == null || o.bankSlug === bank);
  const kinds = KINDS.filter((k) => inBank.some((o) => o.category === k));
  const list = inBank.filter((o) => (kind == null || o.category === kind) && (!q || foldName(o.merchantAr).includes(q)));
  const cardOnly = list.filter((o) => o.cardOnly).length;
  const read = sources.reduce<string | null>((m, s) => (!m || s.checkedAt > m ? s.checkedAt : m), null);
  const pick = (next: () => void) => {
    next();
    setShown(FIRST);
  };

  return (
    <div className="bo-page" dir="rtl">
      <PageBand
        tone="band"
        title="عروض البنوك"
        dek={reply && !reply.failed ? `${offersAr(offers.length)} على بطاقات ${sources.length} جهة. اختر بنكك وشوف عروضه.` : undefined}
        crumbs={[{ label: "تسوّق", href: "/shops" }, { label: "عروض البنوك" }]}
        updated={read ? formatDate(read) : null}
        disclosure={false}
      />
      <div className="rp-container bo-wrap">
        <ShopTabs active="bank" />
        <div className="bo-tools">
          <label className="mw-search bo-search">
            <Search size={18} aria-hidden />
            <input type="search" value={query} onChange={(e) => pick(() => setQuery(e.target.value))} placeholder="اسم المتجر أو الفندق أو المطعم" aria-label="ابحث باسم المتجر" data-testid="input-offers-search" />
          </label>
          {/* On a phone the eleven banks are one list to pick from; on a wide screen, one chip each. */}
          <label className="bo-select">
            <span>البنك</span>
            <select
              value={bank ?? ""}
              onChange={(e) =>
                pick(() => {
                  setBank(e.target.value || null);
                  setKind(null);
                })
              }
              data-testid="select-offers-bank"
            >
              <option value="">كل البنوك ({offers.length})</option>
              {sources.map((s) => (
                <option key={s.bankSlug} value={s.bankSlug}>
                  {s.bankNameAr} ({s.count})
                </option>
              ))}
            </select>
          </label>
          <div className="bo-row bo-banks" role="group" aria-label="البنك">
            <button type="button" className={`mw-chip${bank == null ? " is-on" : ""}`} aria-pressed={bank == null} onClick={() => pick(() => setBank(null))} data-testid="button-offers-bank-all">
              كل البنوك
            </button>
            {sources.map((s) => (
              <button
                type="button"
                key={s.bankSlug}
                className={`mw-chip${bank === s.bankSlug ? " is-on" : ""}`}
                aria-pressed={bank === s.bankSlug}
                onClick={() =>
                  pick(() => {
                    setBank(bank === s.bankSlug ? null : s.bankSlug);
                    setKind(null);
                    trackEvent("offers_filter", { bank: s.bankSlug });
                  })
                }
                data-testid={`button-offers-bank-${s.bankSlug}`}
              >
                {s.bankNameAr} <span className="bo-count">{s.count}</span>
              </button>
            ))}
          </div>
          {kinds.length > 1 ? (
            <div className="bo-row" role="group" aria-label="نوع العرض">
              <button type="button" className={`mw-chip${kind == null ? " is-on" : ""}`} aria-pressed={kind == null} onClick={() => pick(() => setKind(null))} data-testid="button-offers-kind-all">
                كل الأنواع
              </button>
              {kinds.map((k) => (
                <button type="button" key={k} className={`mw-chip${kind === k ? " is-on" : ""}`} aria-pressed={kind === k} onClick={() => pick(() => setKind(kind === k ? null : k))} data-testid={`button-offers-kind-${k}`}>
                  {OFFER_CATEGORY_AR[k]}
                </button>
              ))}
            </div>
          ) : null}
        </div>

        {reply == null ? (
          <p className="bo-line" role="status">نجيب العروض…</p>
        ) : reply.failed ? (
          <p className="bo-line" role="alert" data-testid="text-offers-failed">
            ما قدرنا نجيب العروض الحين.{" "}
            <button type="button" className="btn-outline" onClick={() => reply.retry?.()}>
              جرّب مرة ثانية
            </button>
          </p>
        ) : (
          <>
            <p className="bo-line" data-testid="text-offers-count">
              {offersAr(list.length)}
              {bank ? ` من ${bankName.get(bank) ?? bank}` : ""}، مرتبة: الأقرب انتهاءً أول.
            </p>
            {cardOnly > 0 ? (
              <p className="bo-line is-warn">
                {offersAr(cardOnly)} منها ما تسري لو دفعت بمحفظة الجوال: ادفع بالبطاقة نفسها.
              </p>
            ) : null}
            {list.length === 0 ? (
              <p className="bo-line">ما لقينا عرض بهذا الاسم. جرّب اسم ثاني أو شيل الفلتر.</p>
            ) : (
              <ul className="ot-tiles" data-testid="list-offers">
                {list.slice(0, shown).map((o) => (
                  <OfferTile key={o.id} offer={o} today={today} held={held} bankAr={bankName.get(o.bankSlug) ?? null} where="offers_page" />
                ))}
              </ul>
            )}
            {list.length > shown ? (
              <button type="button" className="btn-outline bo-more" onClick={() => setShown(shown + MORE)} data-testid="button-offers-more">
                شوف {offersAr(Math.min(MORE, list.length - shown))} زيادة
              </button>
            ) : null}
            <details className="bo-sources">
              <summary>من وين العروض؟</summary>
              <p>
                قرأنا كل عرض من صفحة العروض عند البنك نفسه، وتأكدنا من آخر يوم له. الشروط وطريقة الاستخدام والرموز في صفحة كل عرض عند البنك، وما ننسخها هنا.
              </p>
              <ul>
                {sources.map((s) => (
                  <li key={s.bankSlug}>
                    <a href={s.url} target="_blank" rel="noopener">
                      {s.titleAr}
                    </a>
                    : {offersAr(s.count)}، قرأناها {formatDate(s.checkedAt)}.
                  </li>
                ))}
              </ul>
            </details>
          </>
        )}
      </div>
    </div>
  );
}
