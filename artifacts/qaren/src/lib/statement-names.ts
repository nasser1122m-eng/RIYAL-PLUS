import { merchantKey, type DailyCat } from "./daily";

/**
 * The shops a bank statement here names most, as the banks write them: Latin letters, often run together or with
 * the city after («ALBAIK JEDDAH», «HYPERPANDA 1123»), and in Arabic. Each belongs to a kind of spending, so a
 * statement's sums do not wait on anyone's answer for the names everybody knows (28 Nov 2026, the owner: «make sure
 * the reading is smart»). A name here says what the shop sells; how a bank classifies the merchant is the bank's.
 * No price and no offer is kept here, only names.
 *
 * «other» is a kind too: a pharmacy, a hospital, a ride, a cinema. Knowing it is one of those is not the same as
 * not knowing the name.
 */
const BRANDS: [DailyCat, string[]][] = [
  // Bought through an app or a site, and what is paid for on a phone.
  ["online", ["amazon", "امازون", "noon", "نون", "shein", "شي ان", "temu", "تيمو", "aliexpress", "namshi", "نمشي", "hungerstation", "هنقرستيشن", "jahez", "جاهز", "mrsool", "مرسول", "keeta", "كيتا", "toyou", "the chefz", "chefz", "ذا شفز", "ninja", "نينجا", "talabat", "طلبات", "nana", "نعناع", "apple com bill", "apple com", "itunes", "icloud", "google play", "google one", "google storage", "netflix", "نتفلكس", "spotify", "anghami", "انغامي", "shahid", "شاهد", "osn", "disney", "youtube", "playstation", "xbox", "steam", "steamgames", "chatgpt", "openai", "adobe", "canva", "microsoft", "ebay", "iherb", "ounass", "اناس", "farfetch", "sivvi", "styli", "ستايلي", "golden scent", "قولدن سنت", "niceone", "نايس ون", "salla", "سله", "zid"]],
  ["groceries", ["panda", "hyperpanda", "hyper panda", "بنده", "danube", "دانوب", "carrefour", "كارفور", "lulu", "لولو", "tamimi", "تميمي", "othaim", "alothaim", "al othaim", "عثيم", "bindawood", "bin dawood", "بن داود", "farm superstores", "farm superstore", "اسواق المزرعه", "nesto", "نستو", "manuel", "مانويل", "al raya", "alraya", "الرايه", "sadhan", "alsadhan", "السدحان", "spar", "سبار", "meed", "ميد", "aljazera markets", "al jazeera markets", "اسواق الجزيره", "balsharaf", "بالشرف", "ramez", "رامز", "city flower", "grand hyper", "hyper one"]],
  ["fuel", ["sasco", "ساسكو", "aldrees", "al drees", "دريس", "naft", "نفط", "petromin", "بترومين", "wafi energy", "وافي", "liter", "لتر", "orange station", "aljeri", "al jeri", "الجري", "arabian petroleum", "saudi aramco retail", "aramco station"]],
  ["dining", ["albaik", "al baik", "البيك", "herfy", "هرفي", "kudu", "كودو", "mcdonalds", "mcdonald s", "mcdonald", "ماكدونالدز", "burger king", "برجر كنج", "kfc", "كنتاكي", "hardees", "هارديز", "dominos", "domino s", "دومينوز", "pizza hut", "بيتزا هت", "little caesars", "ليتل سيزرز", "maestro pizza", "مايسترو", "shawarmer", "شاورمر", "tazaj", "al tazaj", "الطازج", "romansiah", "al romansiah", "رومانسيه", "starbucks", "ستاربكس", "dunkin", "دانكن", "barns", "بارنز", "tim hortons", "تيم هورتنز", "half million", "نصف مليون", "dr cafe", "د كيف", "costa", "كوستا", "krispy kreme", "كرسبي كريم", "cinnabon", "سينابون", "baskin robbins", "باسكن روبنز", "subway", "صب واي", "texas chicken", "تكساس", "popeyes", "بوبايز", "five guys", "shake shack", "applebees", "applebee s", "chilis", "chili s", "tgi fridays", "nandos", "piatto", "بياتو", "mama noura", "ماما نوره", "hamburgini", "همبرغيني", "section b", "burgerizzr", "برغرايززر", "jan burger", "جان برجر", "kababji", "al nakheel restaurant", "wooden bakery", "paul", "pizza inn", "papa johns", "papa john s", "sbarro", "raising cane s", "wendys", "wendy s", "caribou", "java time", "جافا تايم", "overdose", "اوفر دوز", "camel step", "خطوه جمل", "saadeddin", "سعد الدين", "kunafa", "al baik"]],
  ["shopping", ["jarir", "جرير", "extra", "اكسترا", "ikea", "ايكيا", "home centre", "home center", "هوم سنتر", "home box", "هوم بوكس", "centrepoint", "centerpoint", "سنتربوينت", "max fashion", "city max", "zara", "زارا", "h&m", "h m", "lc waikiki", "splash", "سبلاش", "redtag", "red tag", "ريد تاغ", "r&b", "american eagle", "nike", "نايك", "adidas", "اديداس", "sun sand sports", "sun & sand", "skechers", "sephora", "سيفورا", "faces", "وجوه", "bath body works", "bath and body", "victoria s secret", "pandora", "lazurde", "لازوردي", "abdul samad al qurashi", "القرشي", "arabian oud", "العربيه للعود", "ajmal", "اجمل", "saco", "ساكو", "abyat", "ابيات", "pottery barn", "danube home", "دانوب هوم", "virgin megastore", "almanea", "al manea", "المنيع", "xcite", "x cite", "اكسايت", "magrabi", "مغربي", "toys r us", "mothercare", "babyshop", "baby shop", "bershka", "pull bear", "massimo dutti", "mango", "gap", "next", "marks spencer", "marks & spencer", "debenhams", "دبنهامز", "nayomi", "نعومي", "paris gallery", "باريس غاليري", "gazzaz", "قزاز", "whites cosmetics", "decathlon", "ديكاثلون", "namat", "jarir bookstore"]],
  ["travel", ["saudia", "saudi airlines", "saudi arabian airlines", "الخطوط السعوديه", "flynas", "طيران ناس", "flyadeal", "طيران اديل", "almosafer", "al mosafer", "المسافر", "booking com", "booking", "بوكنق", "agoda", "اجودا", "expedia", "airbnb", "emirates", "طيران الامارات", "qatar airways", "etihad", "gulf air", "egyptair", "turkish airlines", "pegasus", "air arabia", "العربيه للطيران", "wizz air", "riyadh air", "طيران الرياض", "hilton", "هيلتون", "marriott", "ماريوت", "hyatt", "ibis", "novotel", "rotana", "روتانا", "movenpick", "موفنبيك", "sheraton", "radisson", "intercontinental", "holiday inn", "haramain", "قطار الحرمين", "budget rent a car", "yelo", "يلو", "hertz", "avis", "theeb", "ذيب", "lumi", "لومي", "key car rental", "wego", "ويقو", "tajawal", "tripadvisor", "seera"]],
  // Known, and of none of the kinds a card pays back on.
  ["other", ["alnahdi", "al nahdi", "nahdi", "نهدي", "aldawaa", "al dawaa", "الدواء", "whites", "وايتس", "kunooz", "كنوز", "dr sulaiman alhabib", "sulaiman alhabib", "al habib", "الحبيب", "dallah", "دله", "mouwasat", "المواساه", "saudi german", "السعودي الالماني", "fakeeh", "فقيه", "magrabi hospital", "specialized medical", "uber", "اوبر", "careem", "كريم", "bolt", "jeeny", "جيني", "kaiian", "vox cinemas", "vox", "muvi", "موفي", "amc cinemas", "amc", "empire cinemas", "fitness time", "وقت اللياقه", "leejam", "body masters", "بودي ماسترز", "absher", "ابشر", "muqeem", "مقيم", "najm", "نجم", "tawuniya", "التعاونيه", "bupa", "بوبا", "medgulf", "ميدغلف", "stc", "mobily", "موبايلي", "zain", "زين", "lebara", "ليبارا", "virgin mobile", "salam mobile", "saudi electricity", "السعوديه للكهرباء", "national water", "المياه الوطنيه", "mawqif", "موقف", "saudi post", "spl", "سبل", "aramex", "ارامكس", "smsa", "سمسا", "dhl", "fedex", "barber house", "laundry", "مغسله", "حلاق", "صالون"]],
];
/** What a name says of itself, when it is no brand we know: «مطعم …», «… SUPERMARKET», «… HOTEL». */
const WORDS: [DailyCat, string[]][] = [
  ["groceries", ["supermarket", "super market", "hypermarket", "hyper market", "grocery", "groceries", "baqala", "bakala", "mini market", "minimarket", "markets", "سوبرماركت", "هايبرماركت", "هايبر", "بقاله", "تموينات", "اسواق", "mart"]],
  ["fuel", ["petrol", "petroleum", "fuel", "gas station", "filling station", "محطه", "وقود", "بنزين"]],
  ["dining", ["restaurant", "restaurants", "rest", "cafe", "café", "coffee", "bakery", "bakeries", "kitchen", "grill", "grills", "shawarma", "burger", "pizza", "broast", "bukhari", "mandi", "juice", "sweets", "مطعم", "مطاعم", "كافيه", "كوفي", "قهوه", "مقهى", "مخبز", "مخابز", "بوفيه", "مشويات", "شاورما", "برجر", "بيتزا", "بروست", "بخاري", "مندي", "عصيرات", "حلويات", "مطبخ"]],
  ["travel", ["hotel", "hotels", "airlines", "airways", "airline", "resort", "travel", "tourism", "rent a car", "car rental", "فندق", "فنادق", "طيران", "منتجع", "للسفر", "سياحه", "تاجير سيارات"]],
  ["shopping", ["mall", "boutique", "fashion", "perfumes", "perfume", "jewellery", "jewelry", "electronics", "bookstore", "furniture", "optics", "مول", "بوتيك", "ازياء", "عطور", "مجوهرات", "الكترونيات", "مكتبه", "اثاث", "بصريات", "ملابس"]],
  ["other", ["pharmacy", "pharmacies", "hospital", "clinic", "clinics", "medical", "dental", "school", "schools", "university", "academy", "cinema", "cinemas", "parking", "car wash", "صيدليه", "صيدليات", "مستشفى", "مستشفي", "عياده", "عيادات", "مجمع طبي", "مدرسه", "مدارس", "جامعه", "سينما", "مواقف", "مغسله سيارات"]],
];

const bare = (w: string): string => (w.startsWith("ال") && w.length > 4 ? w.slice(2) : w);

/**
 * The kind of spending a statement's shop belongs to by its name alone, or null. A brand is looked for first, as a
 * whole word or words of the name («PANDA 1123 RIYADH»), and for the long ones also run together with what follows
 * («HUNGERSTATIONRIYADH»); then what the name says of itself. Arabic is read with and without «ال».
 */
export function nameCategory(merchant: string): DailyCat | null {
  const key = merchantKey(merchant);
  if (key.length < 2) return null;
  const words = key.split(" ");
  const padded = ` ${key} `;
  const plain = ` ${words.map(bare).join(" ")} `;
  const squashed = key.replace(/\s+/g, "");
  const has = (entry: string): boolean => padded.includes(` ${entry} `) || plain.includes(` ${entry} `);
  for (const [cat, names] of BRANDS) if (names.some((n) => has(n) || (n.length >= 7 && !n.includes(" ") && squashed.includes(n)))) return cat;
  for (const [cat, names] of WORDS) if (names.some(has)) return cat;
  return null;
}
