// ريال+: «وين أدفع؟» (29 Dec 2026, the owner's word after the trial model: «all of them»). At the till he taps
// the kind of place he is in, or types its name («بنده», «نون», «مطعم»), and reads which card to pay with and what
// comes back on the amount. The card and its rate are the engine's own answer for the wallet (lib/cards-engine.js,
// payGuide), so this never disagrees with the figures above it; the name he types is only turned into a kind of
// spending (lib/pay-here.ts). The bank decides how it classifies each shop, and the answer says so.
//
// 1 Jan 2027 (the owner's «okay do it» to «أقل تكرار»): the part is folded under its own title and opens on a
// press. «كل بند وبطاقته» above it now says which card pays each kind, and this part, open, took 645 px of the
// page's 3,297 on a phone to say much of the same again. What only it has is for the till: the shop's name,
// the amount, the bank's ceilings. Arriving from «الرئيسية» («وين أدفع», /cards#pay-here) finds it open.
import { useId, useState } from "react";
import { ChevronDown, Search } from "lucide-react";
import Explain from "@/app/components/Explain";
import Pic from "@/app/components/cards/Pic";
import { categoryMeta } from "@/app/lib/categories";
import { money } from "@/app/lib/format";
import { cn } from "@/app/lib/utils";
import { placeCategory } from "@/lib/pay-here";

const n = (value) => new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(Number(value) || 0);

/**
 * `mine` and `ours` are the guides of his own cards and of the suggested ones; `both` when the two differ.
 * `custom`: the «suggested» cards are ones he chose himself in place of a suggestion (1 Jan 2027, «بدّلها»).
 */
// 1 Jan 2027, the owner's reference for «الرئيسية»: its four places open this tool at the place he pressed (`start`),
// in a sheet of its own (`bare`: no panel and no fold, the sheet carries the title).
export default function PayHere({ mine = [], ours = [], both = false, custom = false, start = null, bare = false }) {
  const hasMine = mine.some((row) => row.slug);
  const [open, setOpen] = useState(() => bare || (typeof window !== "undefined" && window.location.hash === "#pay-here"));
  const bodyId = useId();
  const [which, setWhich] = useState("mine");
  const [place, setPlace] = useState(start || "dining");
  const [typed, setTyped] = useState("");
  const [amount, setAmount] = useState("300");

  const side = both ? which : hasMine ? "mine" : "ours";
  const guide = side === "mine" ? mine : ours;
  const row = guide.find((one) => one.key === place) ?? guide[0];
  if (!row) return null;
  const meta = categoryMeta(row.key);
  const paid = Math.max(0, Number(amount) || 0);
  const back = (paid * row.rate) / 100;
  const limit = row.kindCap || row.cardCap || 0;
  const shown = limit ? Math.min(back, limit) : back;

  const type = (value) => {
    setTyped(value);
    const found = placeCategory(value);
    if (found && guide.some((one) => one.key === found)) setPlace(found);
  };

  return (
    <section id={bare ? undefined : "pay-here"} className={bare ? undefined : "panel scroll-mt-24 p-5"} data-testid="pay-here" data-open={open ? "yes" : "no"}>
      <h2 hidden={bare}>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={bodyId}
          onClick={() => setOpen((value) => !value)}
          className="focus-ring flex min-h-[48px] w-full items-center justify-between gap-3 rounded-[16px] text-start"
          data-testid="pay-toggle"
        >
          <span className="text-[17px] font-extrabold text-ink">وين أدفع؟</span>
          <span className="btn-soft pointer-events-none shrink-0 !gap-1 !px-3.5">
            {open ? "أخفِ" : "افتح"} <ChevronDown className={cn("h-4 w-4 transition-transform motion-reduce:transition-none", open && "rotate-180")} aria-hidden="true" />
          </span>
        </button>
      </h2>

      {open && (
        <div id={bodyId} data-testid="pay-body">
          {!bare && <p className="text-[13px] leading-[1.8] text-ink-soft">اختر المكان واكتب المبلغ، ونقول لك أي بطاقة وكم يرجع لك.</p>}
          {both && (
            <div className="mt-3 grid grid-cols-2 gap-1.5 rounded-full bg-[#FFF4EC] p-1.5 text-center" role="group" aria-label="أي بطاقات" data-testid="pay-which">
              {[
                { id: "mine", label: "بطاقاتي" },
                { id: "ours", label: custom ? "اختياري" : "اقتراح ريال+" },
              ].map((option) => (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={which === option.id}
                  onClick={() => setWhich(option.id)}
                  className={cn("focus-ring min-h-[44px] rounded-full px-2 text-[13px] font-bold transition-colors", which === option.id ? "bg-brand text-on-brand shadow-[0_8px_18px_rgba(243,107,79,0.3)]" : "text-ink-soft")}
                  data-testid={`pay-${option.id}`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          )}
          {!both && side === "ours" && <p className="mt-2 text-[13px] font-bold text-ink-soft">{custom ? "على البطاقات اللي اخترتها." : "على البطاقات اللي نقترحها لك."}</p>}

          <div className="mt-3 grid grid-cols-4 gap-2" role="group" aria-label="المكان">
            {guide.map((one) => {
              const kind = categoryMeta(one.key);
              const Icon = kind.Icon;
              const active = one.key === row.key;
              return (
                <button
                  key={one.key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setPlace(one.key);
                    setTyped("");
                  }}
                  className={cn("focus-ring flex min-h-[74px] flex-col items-center justify-center gap-1.5 rounded-[20px] px-1 py-2.5 text-center transition-colors", active ? "bg-ink text-white" : "bg-[#FFF4EC] text-ink hover:bg-[#FFE9DC]")}
                  data-testid={`place-${one.key}`}
                >
                  <Icon className={cn("h-5 w-5", active ? "text-[#FFD98A]" : "text-brand-deep")} strokeWidth={2} aria-hidden="true" />
                  <span className="text-[13px] font-bold leading-[1.35]">{kind.label}</span>
                </button>
              );
            })}
          </div>

          <div className="mt-2.5 grid grid-cols-[minmax(0,1fr)_auto] gap-2">
            <label className="relative block">
              <span className="sr-only">اسم المكان</span>
              <Search className="pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" aria-hidden="true" />
              <input
                value={typed}
                onChange={(event) => type(event.target.value)}
                placeholder="أو اكتب اسمه: بنده، نون، مطعم"
                className="h-12 w-full rounded-full border border-transparent bg-[#FFF4EC] pl-4 pr-11 text-[17px] font-semibold text-ink outline-none placeholder:text-[13px] placeholder:font-normal placeholder:text-ink-faint focus-visible:ring-2 focus-visible:ring-brand/40"
                data-testid="pay-place"
              />
            </label>
            <label className="flex items-center gap-2 rounded-full bg-[#FFF4EC] pe-4 ps-1.5">
              <span className="sr-only">المبلغ بالريال</span>
              <input
                inputMode="decimal"
                value={amount}
                onChange={(event) => setAmount(event.target.value.replace(/[^\d.]/g, "").slice(0, 7))}
                className="num h-9 w-[76px] rounded-full bg-white text-center text-[17px] font-black text-ink outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
                data-testid="pay-amount"
              />
              <span className="text-[13px] font-bold text-ink-soft">ر.س</span>
            </label>
          </div>
          {typed.trim().length >= 2 && !placeCategory(typed) && (
            <p className="mt-1.5 px-1 text-[13px] text-ink-soft" data-testid="pay-unknown">
              ما عرفنا هذا الاسم. اختر نوع المكان من فوق.
            </p>
          )}

          <div className="mt-3 rounded-[24px] bg-ink p-4 text-white" aria-live="polite" data-testid="pay-answer" data-key={row.key} data-slug={row.slug ?? ""} data-rate={row.rate}>
            {row.slug ? (
              <div className="flex items-center gap-3.5">
                <Pic card={row} className="h-[62px] shrink-0 drop-shadow-[0_6px_10px_rgba(0,0,0,0.35)]" />
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-bold text-[#FFD98A]">
                    {meta.label}: ادفع بهذي
                  </p>
                  <p className="mt-0.5 line-clamp-2 text-[15px] font-extrabold leading-[1.5]">{row.name}</p>
                  <p className="text-[13px] text-white/60">{row.issuer}</p>
                </div>
              </div>
            ) : (
              <p className="text-[15px] font-bold leading-[1.8]">
                ولا بطاقة من {side === "mine" ? "بطاقاتك" : custom ? "اللي اخترتها" : "المقترحة"} ترجّع على «{meta.label}». ادفع بأي وحدة.
              </p>
            )}
            {row.slug && (
              <>
                <p className="mt-3 flex items-baseline justify-between gap-3 border-t border-white/10 pt-3">
                  <span className="text-[13px] text-white/70">
                    يرجع لك من <span className="num font-bold text-white">{n(paid)}</span> ر.س، بنسبة <span className="num font-bold text-white">{n(row.rate)}%</span>
                  </span>
                  <b className="num whitespace-nowrap text-[26px] font-black leading-none text-[#FFD98A]" data-testid="pay-back" data-value={Math.round(shown * 100) / 100}>
                    {money(shown, { decimals: shown > 0 && shown < 100 && !Number.isInteger(shown) ? 2 : 0 })}
                  </b>
                </p>
                <p className="mt-2 text-[13px] leading-[1.9] text-white/60" data-testid="pay-terms">
                  {/* A kind that earns nothing on this card but takes it over its bank's threshold (lib/cards-engine.js, fills). */}
                  {row.fill && (
                    <span data-testid="pay-fill">
                      ما ترجّع على «{meta.label}»، لكن ادفع بها: توصّلك حد الصرف اللي تبدأ منه نِسب البطاقة.{" "}
                    </span>
                  )}
                  {row.kindCap > 0 && (
                    <>
                      {row.sharedCap ? `سقف ${meta.label} مع باقي مشترياتك المحلية` : `سقف ${meta.label}`} <span className="num">{n(row.kindCap)}</span> ر.س بالشهر.{" "}
                    </>
                  )}
                  {row.cardCap > 0 && (
                    <>
                      سقف البطاقة <span className="num">{n(row.cardCap)}</span> ر.س بالشهر.{" "}
                    </>
                  )}
                  {row.from > 0 && (
                    <>
                      النسبة تبدأ من صرف <span className="num">{n(row.from)}</span> ر.س بالشهر على البطاقة.{" "}
                    </>
                  )}
                  {row.capped && "صرفك الشهري يوصّلها السقف. "}
                  البنك هو اللي يصنّف المحل، والعائد حسب شروطه.
                </p>
              </>
            )}
          </div>

          <Explain label="كل الأماكن وبطاقاتها" className="mt-1">
            <ul className="divide-y divide-ink/[0.07]" data-testid="pay-sheet">
              {guide.map((one) => (
                <li key={one.key} className="flex items-center justify-between gap-3 py-2">
                  <span className="font-bold text-ink">{categoryMeta(one.key).label}</span>
                  <span className="min-w-0 flex-1 truncate text-end">{one.slug ? one.name : "أي بطاقة"}</span>
                  <span className="num w-[44px] shrink-0 text-end font-bold text-ink">{n(one.rate)}%</span>
                </li>
              ))}
            </ul>
          </Explain>
        </div>
      )}
    </section>
  );
}
