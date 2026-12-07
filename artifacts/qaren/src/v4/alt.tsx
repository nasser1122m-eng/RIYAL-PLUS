import { useMemo, useState } from "react";
import { ExternalLink } from "lucide-react";
import { KButton, KSheet } from "@/components/kit";
import { alternativesOf, oldestRead, yearlyOf, type Alternative, type Commitment } from "@/lib/commitments";
import { formatDate } from "@/lib/format";
import { PORTING, PORTING_NOTE_AR, operatorOf, talkKind } from "@/lib/negotiate";
import { MOBILE_BRANDS, MOBILE_PLANS, SERVICES, money, wholeRiyals } from "@/lib/subs-catalog";
import { tintOf } from "@/v4/look";

/**
 * V4: the cheaper alternatives of one commitment, and each company's own sign (5 Dec 2026, the owner: «الfunctions مثل
 * البدائل الارخص و المفواضات رجعها على الجديده… مع صور البراندات الارخص»). The list, its order, each line, what it
 * keeps a year and its source are the site's own (lib/commitments.ts alternativesOf: every price is the company's
 * published one, with the day it was read). «بدّلت لها» does what the older page did: the commitment becomes that
 * plan, and what the move keeps a year joins what he has saved here. We move nothing for him.
 */
type Sign = { nameAr: string; logo: string | null };
const host = (url: string): string => { try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return ""; } };
/** The company a commitment or an alternative belongs to: by its published plan, else by the page its price was read from. */
export function signOf(ref: Commitment["ref"] | undefined, source?: string, name?: string): Sign | null {
  if (ref?.type === "mobile") { const b = MOBILE_BRANDS.find((x) => x.id === MOBILE_PLANS.find((p) => p.id === ref.plan)?.brand); if (b) return { nameAr: b.nameAr, logo: b.logo }; }
  if (ref?.type === "service") { const s = SERVICES.find((x) => x.id === ref.service); if (s) return { nameAr: s.nameAr, logo: s.logo }; }
  // A phone company's bill read from his statement carries no plan: its name says whose it is.
  if (name) { const b = MOBILE_BRANDS.find((x) => x.id === operatorOf({ ref: ref ?? undefined, name })); if (b) return { nameAr: b.nameAr, logo: b.logo }; }
  const h = source ? host(source) : "";
  if (h) { const b = [...MOBILE_BRANDS, ...SERVICES].find((x) => x.source && host(x.source) === h); if (b) return { nameAr: b.nameAr, logo: b.logo }; }
  return null;
}
/** A name's first letter for its mark: past «اشتراك عبر» and an Arabic «ال», so «السعودية» is «س», never an «ا». */
const letterOf = (name: string): string => name.trim().replace(/^اشتراك\s+(?:(?:ثاني|ثالث)\s+)?(?:عبر\s+)?/, "").replace(/^ال(?=\S{2})/, "").slice(0, 1);
/** A company's sign: its own logo where the site holds it, its name's first letter otherwise. */
export function BrandSign({ sign, name, size = 44 }: { sign: Sign | null; name: string; size?: number }) {
  // A logo that does not load gives way to the letter, never to a broken picture.
  const [broken, setBroken] = useState(false);
  const logo = !!sign?.logo && !broken;
  // No logo on the site: the name's first letter on a tile of its own colour (v4/look.tsx).
  const tint = tintOf(sign?.nameAr ?? name);
  return (
    <span className={`v4-brand${logo ? "" : " v4-brand--letter"}`} style={{ width: size, height: size, ...(logo ? {} : { background: tint.soft, color: tint.c, borderColor: "transparent" }) }} aria-hidden>
      {logo ? <img src={sign!.logo!} alt="" width={size} height={size} loading="lazy" decoding="async" onError={() => setBroken(true)} /> : <b>{letterOf(sign?.nameAr ?? name)}</b>}
    </span>
  );
}

export function AltWindow({ item, all, today, onClose, onMove, onTalk }: { item: Commitment | null; all: Commitment[]; today: string; onClose: () => void; onMove: (c: Commitment, a: Alternative) => void; onTalk: (c: Commitment) => void }) {
  const list = useMemo(() => (item ? alternativesOf(item, all, today) : []), [item, all, today]);
  if (!item) return null;
  const readOn = oldestRead(list);
  // A phone plan at another company means moving his number: what the regulator's rules say of it stands under the list.
  const his = operatorOf(item);
  const porting = item.ref?.type === "mobile" && list.some((a) => a.apply?.ref?.type === "mobile" && MOBILE_PLANS.find((p) => p.id === (a.apply?.ref as { plan: string }).plan)?.brand !== his);
  return (
    <KSheet open onOpenChange={(v) => !v && onClose()} title={`بدائل أرخص: ${item.name}`} line={`تدفع الحين ${money(Math.round(yearlyOf(item)))} ر.س بالسنة.`}>
      <ul className="v4a-list" data-testid="v4-alt-list">
        {list.map((a) => (
          <li key={a.key} className="v4a-item" data-testid={`v4-alt-${a.key}`}>
            <div className="v4a-top">
              <BrandSign sign={signOf(a.apply?.ref, a.source)} name={a.titleAr} />
              <div className="v4a-what">
                <b>{a.titleAr}</b>
                {a.yearly != null && a.yearly >= 1 ? <span className="v4a-save">وفّر {money(wholeRiyals(a.yearly))} ر.س بالسنة</span> : null}
              </div>
            </div>
            <p>{a.lineAr}</p>
            <div className="v4a-acts">
              {/^https:\/\//.test(a.source) ? <a className="v4a-src" href={a.source} target="_blank" rel="noopener noreferrer">السعر من صفحة الشركة<ExternalLink aria-hidden /></a> : null}
              {a.apply ? <KButton size="row" variant="secondary" onClick={() => (onMove(item, a), onClose())} testId={`v4-alt-move-${a.key}`}>بدّلت لها</KButton> : null}
            </div>
          </li>
        ))}
      </ul>
      {list.length === 0 ? <p className="v4a-note" data-testid="v4-alt-none">ما لقينا سعراً منشوراً أرخص له.</p> : null}
      {readOn ? <p className="v4a-note">الأسعار مقروءة من صفحات الشركات يوم {formatDate(readOn)}، وتتغير. تأكد من السعر قبل تبدّل.</p> : null}
      {porting ? <p className="v4a-note" data-testid="v4-alt-porting">{PORTING_NOTE_AR} <a className="v4a-src" href={PORTING.url} target="_blank" rel="noopener noreferrer">{PORTING.labelAr}، قرأناها يوم {formatDate(PORTING.readOn)}<ExternalLink aria-hidden /></a></p> : null}
      {talkKind(item) ? (
        <div className="v4a-stay" data-testid="v4-alt-talk">
          <p><b>تبي تبقى مع شركتك؟</b> اطلب منهم السعر اللي تشوفه هنا.</p>
          <KButton size="row" variant="secondary" onClick={() => onTalk(item)} testId="v4-alt-button-talk">فاوضهم</KButton>
        </div>
      ) : null}
    </KSheet>
  );
}
