/**
 * «ناوي أشترك» (29 Dec 2026, the owner: «زر اذا يبي يسوي التزام جديد بحياته و يقارن قبلها»).
 *
 * Before he takes on a new commitment he picks its kind, says what he needs where the kind has a size (gigabytes
 * for a phone line, speed for home internet), and reads the published plans that cover it, the cheapest a month
 * first. Every figure is the catalogue's own (lib/subs-catalog.ts), with the page it was read from and the day.
 * Nothing here ranks a company: the order is price alone, and what each plan asks besides its price is said beside it.
 */
import { MOBILE_PLANS, NET_BRANDS, NET_PLANS, READ_ON, READ_ON_3, SERVICES, altRows, brandOf, joinNoteOf, mapsSearch, money, monthOfPlan, perOfPlan, planLineOf, readOnOfNet, readOnOfPlan } from "./subs-catalog";

export type NewKind = "mobile" | "internet" | "gym" | "video" | "music" | "help";
/** The kinds he can compare before committing: the ones we hold published prices for. */
export const NEW_KINDS: NewKind[] = ["mobile", "internet", "gym", "video", "music", "help"];

export interface NewOption {
  /** Unique in the list. */
  key: string;
  /** The key of this plan among commitmentChoices() (lib/our-engine.js), so it is added as the commitment it is. */
  choice: string;
  /** The company, for its logo. */
  brand: string;
  titleAr: string;
  /** What it gives, as its page words it; empty when the name says it all. */
  lineAr: string;
  /** The price as its page prints it: «115 ر.س كل 4 أسابيع», «1,999 ر.س للسنة مقدّم». */
  payAr: string;
  /** What it comes to in a month, to set one plan beside another. */
  monthly: number;
  /** What it asks or says besides the price; empty when nothing. */
  noteAr: string;
  source: string;
  readOn: string;
  /** Where its branches are, for a place he goes to. */
  maps?: string;
}

/** What he is asked first, for a kind sold by size. */
export const NEEDS: Partial<Record<NewKind, { askAr: string; start: string; options: { id: string; labelAr: string }[] }>> = {
  mobile: {
    askAr: "كم إنترنت تحتاج بالشهر؟",
    start: "30",
    options: [
      { id: "10", labelAr: "10 جيجا" },
      { id: "30", labelAr: "30 جيجا" },
      { id: "60", labelAr: "60 جيجا" },
      { id: "all", labelAr: "بلا حدود" },
    ],
  },
  internet: {
    askAr: "أي سرعة تكفي بيتك؟",
    start: "200",
    options: [
      { id: "100", labelAr: "100 ميجا" },
      { id: "200", labelAr: "200 ميجا" },
      { id: "500", labelAr: "500 ميجا" },
      { id: "1000", labelAr: "1000 ميجا" },
    ],
  },
};

const riyals = (n: number): string => `${money(n)} ر.س`;
const join = (parts: (string | false | undefined)[]): string => parts.filter(Boolean).join(" · ");

/**
 * The published plans of a kind that cover what he needs, the cheapest a month first. `need` is one of the kind's
 * NEEDS ids; a kind with no size ignores it. `today` (YYYY-MM-DD) decides which dated offers are still said.
 */
export function newOptions(kind: NewKind, need: string | null, today: string, limit = 8): NewOption[] {
  let rows: NewOption[] = [];
  if (kind === "mobile") {
    const least = need === "all" ? Infinity : Number(need ?? NEEDS.mobile!.start);
    rows = MOBILE_PLANS.filter((p) => p.dataGb == null || p.dataGb >= least).map((p) => ({
      key: `m:${p.id}`,
      choice: `m:${p.id}`,
      brand: p.brand,
      titleAr: `${brandOf(p.brand)?.nameAr ?? p.brand} ${p.name}`,
      lineAr: planLineOf(p),
      payAr: `${riyals(p.price)} ${perOfPlan(p)}`,
      monthly: monthOfPlan(p),
      noteAr: joinNoteOf(p),
      source: p.source ?? brandOf(p.brand)?.source ?? "",
      readOn: readOnOfPlan(p),
    }));
  } else if (kind === "internet") {
    const least = Number(need ?? NEEDS.internet!.start);
    rows = NET_PLANS.filter((p) => p.mbps >= least).map((p) => ({
      key: `n:${p.id}`,
      choice: `n:${p.id}`,
      brand: p.brand,
      titleAr: `${NET_BRANDS[p.brand]} ${p.name}`,
      lineAr: `${p.mbps} ميجا، ${p.tech === "5g" ? "5G" : "ألياف"}`,
      payAr: p.upfront ? `${riyals(p.upfront.total)} مقدّم عن ${p.upfront.months} شهور` : `${riyals(p.price)} بالشهر`,
      monthly: p.price,
      noteAr: join([
        p.tech === "5g" && "السرعة تعتمد على التغطية عند بيتك",
        p.tie ? `عقد ${p.tie} شهر` : "",
        p.forNew && "للمشتركين الجدد",
        p.intro && p.intro.until >= today ? `أول ${p.intro.months} شهور بـ${riyals(p.intro.price)}` : "",
        p.noteAr,
      ]),
      source: p.source,
      readOn: readOnOfNet(p),
    }));
  } else if (kind === "video" || kind === "music") {
    rows = SERVICES.filter((s) => s.kind === kind).flatMap((s) =>
      s.plans.map((p) => ({
        key: `s:${s.id}:${p.id}`,
        choice: `s:${s.id}:${p.id}`,
        brand: s.id,
        titleAr: `${s.nameAr} ${p.name}`,
        lineAr: "",
        payAr: `${p.from ? "من " : ""}${riyals(p.price)} بالشهر`,
        monthly: p.price,
        noteAr: join([
          p.yearly != null && p.yearly < p.price * 12 ? `السنة كاملة بـ${riyals(p.yearly)}، أرخص بـ${riyals(p.price * 12 - p.yearly)} من الدفع الشهري` : "",
          s.offer && (!s.offer.until || s.offer.until >= today) ? s.offer.ar : "",
          s.storePrice && "السعر من متجر التطبيقات، وعند الشركة نفسها ممكن يختلف",
        ]),
        source: s.source,
        readOn: s.readOn ?? READ_ON,
      })),
    );
  } else {
    rows = altRows(kind, 0, today).map((r) => ({
      key: `b:${r.alt.id}:${r.plan.id}`,
      choice: `b:${kind}`,
      brand: r.alt.id,
      titleAr: `${r.alt.nameAr}: ${r.plan.nameAr}`,
      lineAr: r.plan.lineAr ?? "",
      payAr: `${r.plan.from ? "من " : ""}${riyals(r.price)} ${r.plan.per === "month" ? "بالشهر" : r.plan.per === "year" ? "للسنة مقدّم" : "للزيارة"}`,
      monthly: r.yearly / 12,
      noteAr: join([r.onOffer && r.plan.offer?.ar, r.plan.per === "visit" && "حسبناها زيارتين بالأسبوع", r.alt.whereAr ? `السعر مقروء من: ${r.alt.whereAr}` : ""]),
      source: r.alt.source,
      readOn: r.alt.readOn ?? READ_ON_3,
      ...(r.alt.mapsQuery ? { maps: mapsSearch(r.alt.mapsQuery) } : {}),
    }));
  }
  return rows.sort((a, b) => a.monthly - b.monthly || a.titleAr.localeCompare(b.titleAr, "ar")).slice(0, limit);
}
