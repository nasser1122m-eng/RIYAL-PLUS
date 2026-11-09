/**
 * «ريّان» without a language model: answers the follow-up questions people actually type after the
 * results, from the facts of the cards on screen only. Every number comes from the engine.
 * Returns an optional `action` the page carries out itself (switch reward type, change the monthly total).
 */
import { readAmount, readConstraints, readPreference } from "./ai";
import type { CardRewards } from "./rewards";

export interface AnswerCard {
  nameAr: string;
  bankNameAr: string | null;
  isIslamic: boolean | null;
  rewards: CardRewards;
}

export interface RuleAnswer {
  answerAr: string;
  action?: {
    preference?: "cash" | "miles" | "points" | "best";
    monthlyTotal?: number;
    /** New conditions on the cards; `false` lifts one. */
    noFee?: boolean;
    islamicOnly?: boolean;
    /** One card or two, as the visitor asked. */
    walletSize?: 1 | 2;
  };
}

/** The wallet on screen (see routes/advisor.ts), as much as the answers need. */
export interface AnswerWallet {
  verdict: "one" | "two";
  gainTwoYears: number | null;
  twoYear: number;
  singleName: string;
  cards: { card: { nameAr: string }; categoriesAr: string[]; monthlySpend: number }[];
}

const fmt = (n: number) => Math.round(n).toLocaleString("en-US");
const sar = (n: number) => `${fmt(n)} ريال`;
const norm = (t: string) =>
  t
    .replace(/[إأآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/[ً-ْ]/g, "")
    .toLowerCase();

function feeAr(r: CardRewards): string {
  if (r.annualFee == null) return "رسومها السنوية ما هي معلنة";
  if (r.annualFee === 0) return "بدون رسوم سنوية";
  if (r.firstYearFee === 0) return `أول سنة مجانية، بعدها ${sar(r.annualFee)} بالسنة`;
  return `رسومها ${sar(r.annualFee)} بالسنة`;
}

function valueAr(r: CardRewards): string {
  if (r.kind === "cash") return `ترجع لك حوالي ${sar(r.yearlyUnits + r.welcomeCashSar)} أول سنة`;
  const units = `${fmt(r.firstYearUnits)} ${r.unitAr} أول سنة`;
  if (r.firstYearSar == null) return `تجمع ${units}، والبنك ما ينشر قيمتها بالريال`;
  if (r.firstYearSarHigh != null) return `تجمع ${units}، تعادل من ${sar(r.firstYearSar)} (${r.rangeLowAr}) إلى ${sar(r.firstYearSarHigh)} (${r.rangeHighAr})`;
  return `تجمع ${units}، تعادل حوالي ${sar(r.firstYearSar)}`;
}

/** Which of the cards the question names, by a distinctive word of its name or its bank. */
function namedCards(q: string, cards: AnswerCard[]): AnswerCard[] {
  const stop = new Set(["بطاقه", "البطاقه", "الائتمانيه", "ائتمانيه", "فيزا", "ماستركارد", "بنك", "البنك", "مصرف", "من"]);
  return cards.filter((c) => {
    const words = norm(`${c.nameAr} ${c.bankNameAr ?? ""}`)
      .split(/[\s()«»\-–,،]+/)
      .filter((w) => w.length >= 3 && !stop.has(w));
    return words.some((w) => q.includes(w));
  });
}

export function ruleAnswer(
  question: string,
  cards: AnswerCard[],
  monthlyTotal: number,
  filters: { noFee?: boolean; islamicOnly?: boolean; walletSize?: 1 | 2 } = {},
  wallet: AnswerWallet | null = null,
): RuleAnswer {
  const q = norm(question);
  const has = (re: RegExp) => re.test(q);

  // One card or two.
  if (has(/ليش بطاقتين|ليش ثنتين|ليش اثنين|ليش ما تكفي وحده|ليش وحده|ليش بطاقه وحده|ليش ما بطاقتين/)) {
    if (!wallet) return { answerAr: "أحسبها لك على صرفك: لو بطاقتين يزيدون لك فرق يستاهل أنصحك فيهم، وإلا بطاقة وحدة أسهل." };
    const g = wallet.gainTwoYears;
    if (wallet.verdict === "two" && wallet.cards.length === 2) {
      const [a, b] = wallet.cards;
      return {
        answerAr: `لأن كل بطاقة أقوى في شي: «${a.card.nameAr}» ترجع لك أكثر في ${a.categoriesAr.join("، ")}، و«${b.card.nameAr}» في ${b.categoriesAr.join("، ")}.${
          g != null && g > 0 ? ` بالتقسيم هذا يزيد لك ${sar(g)} على سنتين بعد رسوم البطاقتين.` : ""
        }`,
      };
    }
    return {
      answerAr:
        g != null && g > 0
          ? `لأن البطاقة الثانية ما تزيد لك إلا ${sar(g)} على سنتين، وما تستاهل رسوم وتعب بطاقتين. «${wallet.singleName}» تكفيك.`
          : `لأن تقسيم صرفك على بطاقتين ما يزيد لك شي، غالباً يضيّع عليك العرض الترحيبي. «${wallet.singleName}» تكفيك.`,
    };
  }
  const wantsOne = has(/بطاقه وحده بس|وحده بس|بس وحده|ما ابي اكثر من بطاقه|ما ابغي اكثر من بطاقه|ما ابغى اكثر من بطاقه|بطاقه وحده تكفي/) && !has(/رسوم|مجاني|اسلامي/);
  const wantsTwo = has(/بطاقتين|ثنتين|بطاقه ثانيه|اكثر من بطاقه|اكثر من وحده/) && !has(/ليش|الفرق/);
  if (wantsOne && filters.walletSize !== 1) return { answerAr: "تمام، أعطيك أفضل بطاقة وحدة بس.", action: { walletSize: 1 } };
  if (wantsTwo && filters.walletSize !== 2) return { answerAr: "أبشر، أوريك أفضل بطاقتين مع بعض لصرفك.", action: { walletSize: 2 } };

  // «أي بطاقة أستخدم للمطاعم؟» — from the two-card wallet.
  if (wallet && wallet.verdict === "two" && has(/اي بطاقه|اي وحده|وش استخدم|استخدم ايش|ايش استخدم|لمين|لاي/)) {
    const hit = wallet.cards.find((c) => c.categoriesAr.some((cat) => q.includes(norm(cat).replace(/^ال/, ""))));
    if (hit) return { answerAr: `استخدم «${hit.card.nameAr}» في ${hit.categoriesAr.join("، ")}.` };
    return { answerAr: wallet.cards.map((c) => `«${c.card.nameAr}»: ${c.categoriesAr.join("، ")}`).join("\n") };
  }

  // Lift a condition: «عادي فيها رسوم», «مو لازم إسلامية».
  if (filters.noFee && has(/عادي فيها رسوم|عادي رسوم|مو لازم مجانيه|ما يهم الرسوم|ما تفرق الرسوم|ولو فيها رسوم/)) {
    return { answerAr: "تمام، أرجّع لك كل البطاقات حتى اللي فيها رسوم.", action: { noFee: false } };
  }
  if (filters.islamicOnly && has(/مو لازم اسلامي|ما يهم اسلامي|عادي مو اسلامي|اي بطاقه/)) {
    return { answerAr: "تمام، أرجّع لك كل البطاقات.", action: { islamicOnly: false } };
  }
  // A condition on the card: «أبغى وحدة مجانية», «بدون رسوم», «إسلامية بس».
  const wants = readConstraints(question);
  // «هل هي إسلامية؟» / «كم رسومها؟» ask about the cards on screen; anything else with a condition is a request.
  const asksList = has(/هل |كم /) && !has(/ابي|ابغي|ابغى|اريد|ودي|عطني|طلع|ورني|بس|فقط|ابيها|ابغاها/);
  const newNoFee = wants.noFee && !filters.noFee && !asksList;
  const newIslamic = wants.islamicOnly && !filters.islamicOnly && !asksList;
  if (newNoFee || newIslamic) {
    const what = [newNoFee ? "بدون رسوم سنوية" : null, newIslamic ? "متوافقة مع الشريعة" : null].filter(Boolean).join(" و");
    return {
      answerAr: `أبشر، أطلع لك بس البطاقات اللي ${what}.`,
      action: { ...(newNoFee ? { noFee: true } : {}), ...(newIslamic ? { islamicOnly: true } : {}) },
    };
  }

  if (cards.length === 0) return { answerAr: "ما عندي بطاقات على الشاشة الحين. جرّب نوع مكافأة ثاني من الأزرار." };

  const focus = namedCards(q, cards);
  const subject = focus.length > 0 ? focus : cards;
  const top = cards[0];

  // Change the monthly total: «لو صرفي 10 آلاف؟»
  if (has(/صرفي|اصرف|مصروفي|بالشهر|لو صار|لو كان/) && !has(/رسوم|ترحيب/)) {
    const amount = has(/ضعف/) ? monthlyTotal * 2 : has(/نص صرفي|نصف/) ? Math.round(monthlyTotal / 2) : readAmount(question);
    if (amount != null && amount >= 500 && amount <= 500_000 && Math.abs(amount - monthlyTotal) >= 100) {
      return { answerAr: `تمام، أعيد الحسبة على ${sar(amount)} بالشهر.`, action: { monthlyTotal: amount } };
    }
  }

  // Switch reward type: «وش لو كاش باك؟»
  const pref = readPreference(question);
  const switchPref = pref && (pref !== "best" || has(/اعلي قيمه|ما يفرق|مايفرق/));
  if (switchPref && has(/لو|بدل|ابي|ابغي|ابغى|ودي|طيب|وش|غير|حول/) && !has(/استخدم|استبدل|كيف/)) {
    const label = { cash: "الكاش باك", miles: "الأميال", points: "النقاط", best: "الأعلى قيمة" }[pref];
    return { answerAr: `أبشر، أوريك أفضل بطاقات ${label}.`, action: { preference: pref } };
  }

  if (has(/رسوم|سنويه|مجاني|ببلاش|كم تكلف/)) {
    return { answerAr: subject.map((c) => `«${c.nameAr}»: ${feeAr(c.rewards)}.`).join("\n") };
  }

  if (has(/ترحيب|عرض|بونص|bonus|اول ما اطلع/)) {
    return {
      answerAr: subject
        .map((c) => {
          const r = c.rewards;
          if (!r.welcomeAr) return `«${c.nameAr}»: ما عليها عرض ترحيبي معلن الحين.`;
          if (r.welcomeReached === false) return `«${c.nameAr}»: عرضها «${r.welcomeAr}»، بس صرفك ما يوصل شرطه فما حسبته.`;
          return `«${c.nameAr}»: ${r.welcomeAr}`;
        })
        .join("\n"),
    };
  }

  if (has(/استخدم|استبدل|استفيد|اصرف النقاط|اصرف الاميال|وش اسوي|كاش ولا|قسايم|قسائم|افضل استخدام/)) {
    return { answerAr: subject.map((c) => `«${c.nameAr}»: ${c.rewards.bestUseAr ?? "استبدلها من تطبيق البنك."}`).join("\n") };
  }

  if (has(/اسلامي|شرعي|متوافق|حلال|ربا|مرابحه|تورق/)) {
    return {
      answerAr: subject
        .map((c) => `«${c.nameAr}»: ${c.isIslamic ? "البنك يصنّفها متوافقة مع الشريعة" : c.isIslamic === false ? "البنك ما يصنّفها إسلامية" : "ما عندنا تصنيفها"}.`)
        .join("\n"),
    };
  }

  if (has(/راتب|شروط|يقبلني|اهليه|تحويل راتب|ينطبق علي/)) {
    return { answerAr: "شروط القبول (الراتب الأدنى وتحويل الراتب) مكتوبة في «صفحة البطاقة» تحت كل بطاقة، والقرار النهائي للبنك." };
  }

  if (has(/قدم|اطلع|اطلب|كيف احصل|وين اقدم|تقديم/)) {
    return { answerAr: "اضغط «قدّم الآن» تحت البطاقة، يوديك لصفحة التقديم الرسمية في البنك. ونصيحتي تقرأ الرسوم والشروط قبل." };
  }

  if (has(/كيف حسبت|من وين|ليش هالرقم|كيف عرفت|مصدر|دقيق|متاكد/)) {
    return {
      answerAr: `حسبتها من نسب الكسب اللي ينشرها كل بنك على صرفك اللي قلته (${sar(monthlyTotal)} بالشهر)، وضفت العرض الترحيبي لو صرفك يوصل شرطه، وطرحت الرسوم. ${
        top.rewards.valueBasisAr && top.rewards.kind !== "cash" ? `قيمة ال${top.rewards.unitAr}: ${top.rewards.valueBasisAr.replace(/[.。]\s*$/, "")}.` : ""
      } الأرقام تقديرية، تأكد من البنك.`.trim(),
    };
  }

  if (has(/فرق|مقارن|قارن|ايهم|اي وحده|احسن|افضل|ليش الاولي|ليش هذي/) || focus.length >= 2) {
    const list = (focus.length >= 2 ? focus : cards).slice(0, 3);
    const lines = list.map((c) => {
      const net = c.rewards.netFirstYear;
      return `«${c.nameAr}»: ${valueAr(c.rewards)}${net != null ? `، يبقى لك ${sar(net)} بعد الرسوم` : ""}.`;
    });
    return { answerAr: `رتّبتها على اللي يبقى لك بعد الرسوم أول سنة:\n${lines.join("\n")}` };
  }

  if (focus.length === 1) {
    const c = focus[0];
    return { answerAr: `«${c.nameAr}»: ${valueAr(c.rewards)}. ${feeAr(c.rewards)}.${c.rewards.bestUseAr ? ` ${c.rewards.bestUseAr}` : ""}` };
  }

  return {
    answerAr:
      "أقدر أجاوبك عن: الرسوم، العرض الترحيبي، أفضل طريقة تستخدم فيها المكافأة، الفرق بين البطاقات، أو أعيد الحسبة لو قلت «لو صرفي 10 آلاف» أو «وش لو كاش باك».",
  };
}
