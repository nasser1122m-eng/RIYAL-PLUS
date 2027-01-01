// ريال+: «الرئيسية» as the owner's reference draws it (1 Jan 2027): the full figure with its coin, a month or a
// year; how far he has come; «وين أدفع؟» in four places; the step to take next; and the way back to his figures.
// This file only draws. What it says is handed to it (pages/home.jsx reads his own figures; the visual check hands
// it the reference's sample), so no figure is written here.
import StepRow from "@/app/components/board/StepRow";
import { BagIcon, BasketIcon, DiningIcon, FuelIcon, HelpIcon, SlidersIcon } from "@/app/components/board/icons";
import { plain } from "@/app/lib/board";

// From the right, as the reference orders them. The keys are the engine's own kinds of spending.
export const PLACES = [
  { key: "groceries", label: "بقالة", Icon: BasketIcon },
  { key: "dining", label: "مطاعم", Icon: DiningIcon },
  { key: "fuel", label: "بنزين", Icon: FuelIcon },
  { key: "online", label: "أونلاين", Icon: BagIcon },
];
const COIN = "/images/coin.svg";

export function Track({ progress, period = "month" }) {
  const back = period === "year" ? progress.year : progress.month;
  return (
    <div className="rph-track" data-testid="home-progress" data-done={progress.done} data-total={progress.total}>
      <div className="rph-spread">
        <strong>تقدّمك</strong>
        <span>
          <bdi>{progress.done}</bdi> من <bdi>{progress.total}</bdi>
        </span>
      </div>
      <progress value={progress.done} max={Math.max(1, progress.total)} aria-label={`طبّقت ${progress.done} من ${progress.total} خطوات`} />
      <small>
        العائد المتوقّع من خطواتك المطبّقة{" "}
        <b data-testid="home-back" data-value={back}>
          <bdi dir="ltr">{plain(back)}</bdi> ريال {period === "year" ? "سنويًا" : "شهريًا"}
        </b>
      </small>
    </div>
  );
}

export default function HomeBoard({ amount, progress, period, onPeriod, payFrom, next, nextNote, onHow, onPlace, onEdit }) {
  const shown = period === "month" ? amount.month : amount.year;
  return (
    <div className="rph" data-testid="home-board">
      <div className="rph-grid">
        <div className="rph-primary">
          <section className="rph-hero" aria-labelledby="rph-figure" data-testid="home-figure">
            <img className="rph-orb" src={COIN} alt="" />
            {/* 2 Jan 2027: the figure holds every saving he can take, so where part of it asks him to accept a
                difference (a smaller plan, another gym) it is worded as a ceiling. The split is one tap away. */}
            <h1 className="rph-label" id="rph-figure" data-testid="home-label" data-upto={amount.upTo ? "1" : "0"}>
              {amount.upTo ? "تقدر توفّر لغاية" : "توفيرك المتوقّع"}
            </h1>
            {/* A figure of seven characters or more («100,000») is set smaller, so it stays beside the coin. */}
            <p className={plain(shown).length > 6 ? "rph-num rph-num-long" : "rph-num"} data-testid="home-amount" data-month={amount.month} data-year={amount.year} data-sure={amount.sure ?? amount.year} data-value={shown}>
              <bdi>{plain(shown)}</bdi> <span>ريال</span>
            </p>
            <div className="rph-switch" role="group" aria-label="الرقم بالشهر أو بالسنة">
              {/* The year comes first: it is the side the figure opens on (2 Jan 2027). */}
              <button type="button" aria-pressed={period !== "month"} onClick={() => onPeriod("year")} data-testid="period-year">
                سنوي
              </button>
              <button type="button" aria-pressed={period === "month"} onClick={() => onPeriod("month")} data-testid="period-month">
                شهري
              </button>
            </div>
            <button type="button" className="rph-formula" onClick={onHow} data-testid="home-how">
              <HelpIcon size={16} />
              كيف حسبناها؟
            </button>
          </section>
          <Track progress={progress} period={period} />
        </div>

        <div className="rph-second">
          <div className="rph-title">
            <h2>وين أدفع؟</h2>
            <small data-testid="pay-from">{payFrom}</small>
          </div>
          <div className="rph-cats">
            {PLACES.map(({ key, label, Icon }, index) => (
              <button key={key} type="button" className={`rph-cat rph-k${index}`} onClick={() => onPlace(key)} data-testid={`home-place-${key}`}>
                <span>
                  <Icon size={25} />
                </span>
                {label}
              </button>
            ))}
          </div>

          {/* The reference has «كل الخطوات» here, leading to «خطتي». 21:12, the owner: «شيل خطتي ما يحتاجها». Each step is
              found in its own section: his cards in «بطاقاتي», his commitments in «باقاتي». */}
          <div className="rph-title">
            <h2>خطوتك الجاية</h2>
          </div>
          {next ? <StepRow step={next} period={period} testid="home-next" /> : <p className="rph-quiet" data-testid="home-no-step">{nextNote}</p>}

          <button type="button" className="rph-edit" onClick={onEdit} data-testid="home-edit">
            <SlidersIcon size={18} />
            تعديل أرقامي
          </button>
        </div>
      </div>
    </div>
  );
}
