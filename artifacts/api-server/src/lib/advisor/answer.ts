/**
 * «ريال بلس» without a language model: answers the follow-up questions people actually type after the
 * results, from the facts of the cards on screen only. Every number comes from the engine.
 * Returns an optional `action` the page carries out itself (switch reward type, change the monthly total).
 */
import { isQuestion, norm as readerNorm, readAmount, readCategories, readCategoryAmounts, readConstraints, readPreference } from "./reader";
import { CATEGORY_AR, type CardRewards } from "./rewards";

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
    /** A new monthly amount for named categories («صرفي على المطاعم 3000»). */
    amounts?: Record<string, number>;
    /** New conditions on the cards; `false` lifts one. */
    noFee?: boolean;
    islamicOnly?: boolean;
    /** How many cards, as the visitor asked; `groups` pins categories to cards ([] clears it). */
    walletSize?: 1 | 2 | 3;
    groups?: string[][];
  };
}

/** The wallet on screen (see routes/advisor.ts), as much as the answers need. */
export interface AnswerWallet {
  size: 1 | 2 | 3;
  gainTwoYears: number | null;
  nextGainTwoYears: number | null;
  twoYear: number;
  singleName: string | null;
  maxSize?: 1 | 2 | 3;
  cards: {
    card: { nameAr: string; bankNameAr?: string | null; isIslamic?: boolean | null };
    categoriesAr: string[];
    monthlySpend: number;
    rewards?: CardRewards;
    lines?: { categoryAr: string; monthly: number; ratePct: number | null }[];
  }[];
}

const fmt = (n: number) => Math.round(n).toLocaleString("en-US");
const sar = (n: number) => `${fmt(n)} ريال`;
const pct = (n: number) => `${n >= 10 ? Math.round(n) : Math.round(n * 10) / 10}%`;
const norm = readerNorm;
const twoYears = (r: CardRewards) => (r.netFirstYear ?? 0) + (r.netYearly ?? r.netFirstYear ?? 0);
const COUNT_AR = { 1: "بطاقة وحدة", 2: "بطاقتين", 3: "ثلاث بطاقات" } as const;
const PREF_AR = { cash: "الكاش باك", miles: "الأميال", points: "النقاط", best: "الأعلى قيمة" } as const;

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

/** Which cards the question names, by a distinctive word of the card's name or its bank. */
function namedCards(q: string, cards: AnswerCard[]): AnswerCard[] {
  const stop = new Set(["بطاقه", "البطاقه", "الائتمانيه", "ائتمانيه", "فيزا", "ماستركارد", "بنك", "البنك", "مصرف", "من", "بلاتينيوم", "بلاتينوم", "البلاتينيه", "سيجنتشر", "سيغنتشر", "انفينيت", "إنفينيت", "انفينت", "وورلد", "الاسلاميه"]);
  return cards.filter((c) => {
    const ws = norm(`${c.nameAr} ${c.bankNameAr ?? ""}`)
      .split(/[\s()«»\-–,،]+/)
      .map((w) => w.replace(/^ال(?=...)/, ""))
      .filter((w) => w.length >= 3 && !stop.has(w));
    return ws.some((w) => q.includes(w));
  });
}

const join = (parts: string[]) => (parts.length <= 1 ? parts.join("") : `${parts.slice(0, -1).join("، ")} و${parts[parts.length - 1]}`);

export function ruleAnswer(
  question: string,
  cards: AnswerCard[],
  monthlyTotal: number,
  filters: { noFee?: boolean; islamicOnly?: boolean; walletSize?: 1 | 2 | 3; groups?: string[][] } = {},
  wallet: AnswerWallet | null = null,
): RuleAnswer {
  const q = norm(question);
  const has = (re: RegExp) => re.test(q);
  const asking = isQuestion(question);

  // Every card on screen: the wallet's and the single-card list's.
  const pool: AnswerCard[] = [...cards];
  for (const w of wallet?.cards ?? []) {
    if (w.rewards && !pool.some((c) => c.nameAr === w.card.nameAr))
      pool.push({ nameAr: w.card.nameAr, bankNameAr: w.card.bankNameAr ?? null, isIslamic: w.card.isIslamic ?? null, rewards: w.rewards });
  }

  // ---- «ليش بطاقتين؟»: why this many cards.
  // Thanks / small talk.
  if (has(/^(شكرا|شكراً|مشكور|يعطيك العافيه|تسلم|جزاك الله|ثانكس|thanks|thank you|طيب جميل|جميل|حلو|زين|تمام|اوكي|ok)([\s،.!]|$)/) && q.split(" ").length <= 4)
    return { answerAr: "العفو! لو تبي أغيّر شي (عدد البطاقات، نوع المكافأة، أو صرفك) قل لي وأعيد الحسبة." };

  if (has(/ليش (بطاقتين|ثنتين|اثنين|ثلاث|ثلاثه|وحده|بطاقه وحده|ما تكفي وحده|ما بطاقتين|ما ثلاث)|وحده تكفي ولا|تكفي وحده ولا|بطاقه وحده تكفي/)) {
    if (!wallet) return { answerAr: "أحسبها لك على صرفك: لو بطاقة زيادة تعطيك فرق يستاهل أنصحك فيها، وإلا الأقل أسهل." };
    const g = wallet.gainTwoYears;
    const enoughAsked = has(/تكفي/);
    if (wallet.size >= 2) {
      const parts = wallet.cards.map((c) => {
        const best = (c.lines ?? []).filter((l) => l.ratePct != null).sort((x, y) => y.monthly - x.monthly)[0];
        const why = best ? `ترجع ${pct(best.ratePct!)} في ${best.categoryAr}` : `أقوى في ${c.categoriesAr.join("، ")}`;
        const welcome = c.rewards && (c.rewards.welcomeUnits > 0 || c.rewards.welcomeCashSar > 0) ? " وعرضها الترحيبي يوصل بصرفك عليها" : "";
        return `«${c.card.nameAr}» ${why}${welcome}`;
      });
      return {
        answerAr: `${enoughAsked ? `لا، ${COUNT_AR[wallet.size]} أعلى لك. ` : ""}لأن كل بطاقة أقوى في شي: ${parts.join("، و")}.${
          g != null && g > 0 ? ` بالتقسيم هذا يبقى لك ${sar(g)} زيادة على سنتين بعد رسومهم كلهم، مقارنة بأعلى بطاقة وحدة قيمة.` : ""
        }`,
      };
    }
    const n = wallet.nextGainTwoYears;
    const yes = enoughAsked ? "إيه تكفيك. " : "";
    return {
      answerAr:
        yes +
        (n != null && n > 0
          ? `لأن أحسن تقسيم على بطاقتين ما يزيد لك إلا ${sar(n)} على سنتين، وما يستاهل رسوم وكشف حساب زيادة. «${wallet.singleName}» تكفيك.`
          : wallet.maxSize === 1
            ? `لأن صرفك كله في نوع واحد، فبطاقة وحدة هي الأعلى قيمة: «${wallet.singleName}».`
            : `لأن تقسيم صرفك على بطاقتين أو ثلاث يطلع أقل بعد الرسوم، غالباً يضيّع عليك العرض الترحيبي. «${wallet.singleName}» تكفيك.`),
    };
  }

  // ---- Requests that change the plan. All of them in one message are honoured together.
  const action: NonNullable<RuleAnswer["action"]> = {};
  const said: string[] = [];
  const wanted = readConstraints(question);

  if (wanted.groups && wanted.groups.length >= 2) {
    action.walletSize = wanted.groups.length as 2 | 3;
    action.groups = wanted.groups;
    said.push(`أدوّر لك ${COUNT_AR[action.walletSize]} بالتقسيم اللي تبيه`);
  } else if (wanted.walletSize && (filters.walletSize !== wanted.walletSize || (filters.groups?.length ?? 0) > 0)) {
    action.walletSize = wanted.walletSize;
    action.groups = [];
    said.push(wanted.walletSize === 1 ? "أعطيك أعلى بطاقة وحدة قيمة" : `أوريك أعلى ${COUNT_AR[wanted.walletSize]} قيمة مع بعض`);
  }
  if (wanted.noFee === true && !filters.noFee) {
    action.noFee = true;
    said.push("بس اللي بدون رسوم سنوية");
  } else if (wanted.noFee === false && filters.noFee) {
    action.noFee = false;
    said.push("حتى اللي فيها رسوم");
  }
  if (wanted.islamicOnly === true && !filters.islamicOnly) {
    action.islamicOnly = true;
    said.push("بس المتوافقة مع الشريعة");
  } else if (wanted.islamicOnly === false && filters.islamicOnly) {
    action.islamicOnly = false;
    said.push("حتى اللي مو مصنّفة إسلامية");
  }

  // Switch reward type: «وش لو كاش باك؟», «طيب أميال» — not when the sentence is about using or valuing rewards.
  const pref = readPreference(question);
  if (
    pref &&
    (pref !== "best" || has(/(اعلي|اعلى) قيمه|ما يفرق|مايفرق|مو مهم/)) &&
    has(/(^|\s)(لو|بدل|ابي|ودي|طيب|غير|حول|خلها|خليها|نجرب|جرب)(\s|$)|^(كاش|اميال|نقاط)/) &&
    !has(/استخدم|استبدل|اصرف (النقاط|الاميال)|قيمه|تسوي|تساوي/)
  ) {
    action.preference = pref;
    said.push(`أفضّلها لك على ${PREF_AR[pref]}`);
  }

  // A new monthly spend: «لو صرفي 12 ألف», «لو صرفي الضعف» — not points or miles, not one category.
  const aboutRewards = has(/نقط|نقاط|ميل|اميال/);
  const read = readCategories(question);
  // «السفر» alone means the trips themselves, not spending abroad.
  const namedCats = read.filter((c) => !(c === "international" && read.includes("travel") && !has(/برا|بره|خارج|دولي|اجنبي/)));
  if (!aboutRewards && has(/(صرفي|مصروفي|اصرف|صرف|ميزانيتي)/)) {
    // «صرفي على المطاعم 3000» / «صرفي مطاعم 2000 وبنزين 500»: per-category amounts.
    const each = Object.fromEntries(Object.entries(readCategoryAmounts(question)).filter(([, v]) => v! >= 50 && v! <= 500_000)) as Record<string, number>;
    if (Object.keys(each).length > 0) {
      action.amounts = each;
      said.push(`أحط ${join(Object.entries(each).map(([k, v]) => `${CATEGORY_AR[k as keyof typeof CATEGORY_AR]} ${sar(v)}`))} بالشهر`);
    } else if (namedCats.length === 0) {
      const amount = has(/ضعف/) ? monthlyTotal * 2 : has(/نص صرفي|نصف صرفي|النص/) ? Math.round(monthlyTotal / 2) : readAmount(question);
      if (amount != null && amount >= 500 && amount <= 500_000 && Math.abs(amount - monthlyTotal) >= 100) {
        action.monthlyTotal = amount;
        said.push(`أعيد الحسبة على ${sar(amount)} بالشهر`);
      }
    }
  }
  if (said.length > 0) return { answerAr: `أبشر، ${join(said)}.`, action };

  // ---- Questions about what is on screen.
  if (pool.length === 0) return { answerAr: "ما عندي بطاقات على الشاشة الحين. جرّب نوع مكافأة ثاني من الأزرار." };
  const focus = namedCards(q, pool);
  const subject = focus.length > 0 ? focus : cards.length > 0 ? cards : pool;
  const top = subject[0];

  // A bank named that is not on screen.
  const banks = ["الراجحي", "الانماء", "الاهلي", "ساب", "الاول", "الرياض", "العربي", "الفرنسي", "البلاد", "الجزيره", "الاستثمار", "ميم", "الامارات"];
  const missingBank = banks.find((b) => q.includes(b) && !pool.some((c) => norm(`${c.nameAr} ${c.bankNameAr ?? ""}`).includes(b)));

  // «أي بطاقة أستخدم للمطاعم؟» / «وش أفضل وحدة للسفر؟» / «وين أدفع بكل بطاقة؟» — from the wallet.
  if (wallet && (namedCats.length > 0 || has(/وين اصرف|وين ادفع|كل بطاقه|بايش ادفع|بوش ادفع/))) {
    // «السفر» alone means the trips themselves, not spending abroad.
    const cats = namedCats.slice(0, 3);
    if (cats.length > 0) {
      const said: string[] = [];
      const missing: string[] = [];
      for (const cat of cats) {
        const hit = wallet.cards.find((c) => c.categoriesAr.includes(CATEGORY_AR[cat]));
        const line = hit?.lines?.find((l) => l.categoryAr === CATEGORY_AR[cat]);
        if (hit && (line?.monthly ?? 1) > 0) said.push(`في ${CATEGORY_AR[cat]} ادفع بـ«${hit.card.nameAr}»${line?.ratePct != null ? `، ترجع لك ${pct(line.ratePct)}` : ""}.`);
        else missing.push(CATEGORY_AR[cat]);
      }
      // A category the visitor never gave an amount for: ask for it instead of guessing.
      if (missing.length > 0)
        said.push(`ما ذكرت لي صرف على ${missing.join(" و")}، قل لي مثلاً «صرفي على ${missing[0]} 2000» وأحسب لك أفضل بطاقة له.`);
      return { answerAr: said.join("\n") };
    }
    if (wallet.size >= 2 || has(/وين اصرف|وين ادفع|كل بطاقه|بايش ادفع|بوش ادفع/))
      return { answerAr: wallet.cards.map((c) => `«${c.card.nameAr}»: ادفع فيها ${c.categoriesAr.join("، ")}`).join("\n") };
  }

  // «لو أسافر كثير؟»: travel is a spend the visitor has to give.
  if (asking && has(/اسافر|سفري|سفرات/) && namedCats.length === 0)
    return { answerAr: "لو تسافر كثير قل لي كم تصرف على السفر بالشهر، مثل «صرفي على السفر 2000»، وأعيد الحسبة. وإذا تبي أميال اكتب «أميال»." };

  // «كم قيمة النقطة؟»
  if (has(/قيمه (النقطه|النقاط|الميل|الاميال)|(النقطه|الميل) (كم|بكم) (تسوي|تساوي)|كم (تسوي|تساوي) (النقطه|الميل)/)) {
    const valued = subject.filter((c) => c.rewards.kind !== "cash");
    if (valued.length === 0) return { answerAr: "البطاقات اللي قدامك كاش باك، ترجع لك ريالات مباشرة بدون نقاط." };
    return { answerAr: valued.map((c) => `«${c.nameAr}»: ${c.rewards.valueBasisAr ?? "البنك ما ينشر قيمتها بالريال"}.`).join("\n") };
  }

  // «كم يرجع لي بالشهر؟»
  if (has(/بالشهر|شهريا|كل شهر/) && has(/يرجع|ترجع|اكسب|يجيني/)) {
    return { answerAr: subject.map((c) => `«${c.nameAr}»: حوالي ${sar(Math.max(0, (c.rewards.netYearly ?? c.rewards.netFirstYear ?? 0) / 12))} بالشهر بعد الرسوم، من غير العرض الترحيبي.`).join("\n") };
  }

  // Lounges and other benefits are not in Rayyan's data.
  if (has(/صالات|صاله|لاونج|lounge|تامين سفر|كونسيرج/))
    return { answerAr: "مزايا مثل دخول الصالات وتأمين السفر مكتوبة في «صفحة البطاقة»، ريال بلس يحسب العوائد بالريال بس." };

  // FX: «كم رسوم الصرف برا؟»
  if (has(/(رسوم|عموله|نسبه).*(برا|الخارج|خارج|دولي|عمله|عملات|اجنبي)|(برا|الخارج|خارج).*(رسوم|عموله)/)) {
    return {
      answerAr: subject
        .map((c) => `«${c.nameAr}»: ${c.rewards.fxCost != null && c.rewards.fxCost > 0 ? `تكلّفك حوالي ${sar(c.rewards.fxCost)} بالسنة على صرفك برا` : "ما عليها تكلفة صرف برا محسوبة على صرفك"}.`)
        .join("\n"),
    };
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

  if (has(/استخدم|استبدل|استفيد|اصرف (ال)?(نقاط|اميال)|اصرف .*(نقطه|نقاط|ميل)|وش اسوي|كاش ولا|قسايم|قسائم|افضل استخدام/)) {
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

  if (has(/فرق|مقارن|قارن|ايهم|اي وحده|احسن|افضل|ليش الاولي|ليش هذي/) || focus.length >= 2 || missingBank) {
    const list = [...(focus.length >= 2 ? focus : cards)].sort((x, y) => twoYears(y.rewards) - twoYears(x.rewards)).slice(0, 3);
    const lines = list.map((c) => `«${c.nameAr}»: يبقى لك ${sar(twoYears(c.rewards))} على سنتين بعد الرسوم (${valueAr(c.rewards)}، ${feeAr(c.rewards)}).`);
    const note = missingBank ? `\nبطاقات ${missingBank} ما طلعت في أعلى النتائج لصرفك.` : "";
    return { answerAr: `رتّبتها على اللي يبقى لك على سنتين بعد الرسوم:\n${lines.join("\n")}${note}` };
  }

  if (focus.length === 1) {
    const c = focus[0];
    return { answerAr: `«${c.nameAr}»: ${valueAr(c.rewards)}. ${feeAr(c.rewards)}.${c.rewards.bestUseAr ? ` ${c.rewards.bestUseAr}` : ""}` };
  }

  return {
    answerAr:
      asking || cards.length === 0
        ? "أقدر أجاوبك عن: الرسوم، العرض الترحيبي، كيف تستفيد من المكافأة، وين تدفع بكل بطاقة، الفرق بين البطاقات، أو أعيد الحسبة لو قلت «لو صرفي 10 آلاف» أو «وش لو كاش باك»."
        : "ما فهمت عليك تماماً. جرّب: «أبغى بطاقة وحدة بس»، «بدون رسوم»، «لو صرفي 12 ألف»، أو اسألني «وش الفرق بينها؟».",
  };
}
