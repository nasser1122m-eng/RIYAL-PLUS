import test from "node:test";
import assert from "node:assert/strict";
import { gmailSearches, rankGmailCandidates } from "./email-search";

test("quick Gmail searches combine two-month billing evidence with longer cycles and their status changes", () => {
  assert.ok(gmailSearches.length <= 32);
  assert.ok(gmailSearches.filter(s => s.snippets).length <= 7);
  assert.equal(new Set(gmailSearches.map(s => s.query)).size, gmailSearches.length);
  const queries = gmailSearches.map(s => s.query).join(" ");
  for (const term of ["اشتراك", "تجديد", "إلغاء", "trial", "recurring", "invoice", "apple.com", "Google Play", "Shahid", "stc.com.sa"]) {
    assert.ok(queries.includes(term), term);
  }
  const extended = gmailSearches.filter(s => s.query.startsWith("newer_than:13m "));
  assert.equal(extended.length, 2);
  assert.equal(gmailSearches.filter(s => s.query.startsWith("newer_than:2m ")).length, gmailSearches.length - 2);
  assert.ok(extended.some(s => s.query.includes("quarterly") && s.query.includes("سنوي")));
  for (const months of [2, 13]) {
    const changes = gmailSearches.find(s => s.query.startsWith("newer_than:" + months + "m ") && s.query.includes("will not renew"));
    assert.ok(changes?.snippets);
    for (const term of ["إيقاف التجديد", "payment failed", "subscription expired", "refund issued", "auto renewal disabled"]) {
      assert.ok(changes.query.includes(term), term);
    }
  }
  for (const {query} of gmailSearches) {
    for (const folder of ["spam", "trash", "sent", "drafts"]) assert.ok(query.includes("-in:" + folder));
  }
});

test("a repeated merchant cannot bury rare receipts, trials, or cancellation notices", () => {
  const noisy = Array.from({ length: 497 }, (_, index) => "receipt-" + index);
  const snippets = new Map(noisy.map((id, i) => [id, "MyApp subscription renewed. Receipt #" + i + " SAR 45"]));
  snippets.set("old", "Unfamiliar Co annual subscription payment billed SAR 220");
  snippets.set("cancel", "Your MyApp subscription has been cancelled");
  snippets.set("trial", "بدأت فترة التجربة المجانية في تطبيق آخر");
  const first = [...noisy, "old", "cancel", "trial"];
  const ranked = rankGmailCandidates([first, noisy, ["cancel"], ["trial"], ["niche"]], snippets);
  assert.deepEqual(new Set(ranked.slice(0, 5)), new Set(["receipt-0", "old", "cancel", "trial", "niche"]));
  assert.equal(ranked.length, first.length + 1);
  assert.deepEqual(new Set(ranked), new Set([...first, "niche"]));
});

test("missing snippet or failed search still gives each merchant a shot and keeps newest first", () => {
  const pools = gmailSearches.map((_, i) => i === 1 ? [] : ["same", "same", "new-" + i, "old-" + i]);
  const ranked = rankGmailCandidates(pools, new Map());
  assert.equal(ranked[0], "same");
  assert.equal(ranked.length, new Set(pools.flat()).size);
  for (const [i, ids] of pools.entries()) {
    if (!ids.length) continue;
    assert.ok(ranked.slice(0, 40).includes("new-" + i));
    assert.ok(ranked.indexOf("new-" + i) < ranked.indexOf("old-" + i));
  }
  assert.deepEqual(rankGmailCandidates([], new Map([["hidden", "Your subscription renewed"]])), []);
});

test("strong charges outrank marketing, and matching templates with changed dates stay available", () => {
  const snippets = new Map([
    ["ad", "Special offer, subscribe now to our monthly subscription"],
    ["paid", "تم تجديد اشتراكك في شاهد ١٢ فبراير بمبلغ ٤٩ ريال"],
    ["older", "تم تجديد اشتراكك في شاهد ١٢ يناير بمبلغ ٣٩ ريال"],
    ["other", "The software license has expired"],
  ]);
  const ranked = rankGmailCandidates([["ad","paid","older","other"]], snippets);
  assert.equal(ranked[0], "paid");
  assert.ok(ranked.indexOf("other") < ranked.indexOf("ad"));
  assert.ok(ranked.indexOf("older") > ranked.indexOf("paid"));
});

test("a second real receipt template is read early without letting repeated charges monopolize the pass", () => {
  const recent = ["a-new", "a-previous", "a-first", ...Array.from({length: 250}, (_, i) => "misc-" + i)];
  const snippets = new Map([
    ["a-new", "Streamclub subscription renewed. Receipt #77 SAR 45"],
    ["a-previous", "Streamclub subscription renewed. Receipt #66 SAR 45"],
    ["a-first", "Streamclub subscription renewed. Receipt #51 SAR 45"],
  ]);
  const ranked = rankGmailCandidates([recent, recent], snippets);
  assert.ok(ranked.indexOf("a-new") < ranked.indexOf("a-previous"));
  assert.ok(ranked.indexOf("a-previous") < 15);
  assert.ok(ranked.indexOf("a-first") > 100);
  assert.equal(new Set(ranked).size, recent.length);
  assert.equal(ranked.length, recent.length);
});

test("latest cancellation notices take precedence over older repeated events and unrelated receipts", () => {
  const noise = Array.from({length:500}, (_, i) => "mail-" + i);
  const pools = gmailSearches.map(({query}) =>
    query.includes("will not renew") ? query.includes("13m") ? ["recent","long"] : ["recent","previous"] : [...noise]);
  const snippets = new Map([
    ["recent", "Auto renewal turned off"],
    ["previous", "My subscription cancelled expired membership renewal refunded payment SAR 20"],
    ["long", "تم إلغاء اشتراكك السنوي"],
  ]);
  const ranked = rankGmailCandidates(pools, snippets);
  assert.ok(ranked.indexOf("recent") < 10);
  assert.ok(ranked.indexOf("recent") < ranked.indexOf("previous"));
  assert.ok(ranked.indexOf("previous") < ranked.indexOf("long"));
  assert.ok(ranked.indexOf("long") < 70);
});

test("direct web and processor searches can find company-only invoices without subscription wording", () => {
  for (const [company, product, domain, arabic] of [
    ["OpenAI", "ChatGPT", "from:openai.com", "شات جي بي تي"],
    ["Anthropic", "Claude", "from:anthropic.com", "كلود"],
  ] as const) {
    const direct = gmailSearches.find(s => s.query.includes(domain))?.query;
    const processor = gmailSearches.find(s => s.query.includes("from:stripe.com") && s.query.includes(company))?.query;
    assert.ok(direct && processor);
    assert.ok(direct.includes("subject:" + company) && direct.includes("subject:" + product));
    assert.ok(processor.includes("from:apple.com") && processor.includes("from:googleplay-noreply"));
    assert.ok(processor.includes(product) && processor.includes(arabic));
    for (const query of [direct, processor]) {
      assert.match(query, /^newer_than:2m /);
      assert.match(query, /\{receipt invoice [^}]*"trial ends"[^}]*cancelled[^}]*إيصال[^}]*فاتورة[^}]*\}/);
      assert.ok(query.includes('-subject:"API credits"'));
    }
  }
});

test("both web plans get two matching charges and status checks amid competing mail", () => {
  const expected: string[] = [];
  const snippets = new Map<string, string>();
  const pools = gmailSearches.map(({query}, i) => {
    const other = Array.from({length: 485}, (_, j) => "other-" + i + "-" + j);
    const vendor = query.includes("OpenAI") ? "OpenAI" : query.includes("Anthropic") ? "Anthropic" : "";
    if (!vendor) return other;
    const processor = query.includes("from:stripe.com");
    const prefix = (processor ? "processor-" : "web-") + vendor;
    const invoice = processor ? vendor === "OpenAI" ? "Invoice from OpenAI OpCo" : "فاتورة اشتراك كلود"
      : vendor === "OpenAI" ? "Your receipt from OpenAI, LLC" : "Your receipt from Anthropic, PBC";
    const candidates = [
      "Receipt for API credits",
      "Start your free trial now",
      "Your login code",
      processor ? "تم إلغاء اشتراكك" : "Your " + vendor + " subscription has been canceled",
      processor ? "تنتهي تجربتك المجانية غدا" : "Your trial ends tomorrow",
      invoice + " #1234",
      invoice + " #1233",
    ].map((text, j) => {
      const id = prefix + "-" + j;
      snippets.set(id, text);
      if (j >= 3) expected.push(id);
      return id;
    });
    return [...candidates.slice(0, 3), ...other, ...candidates.slice(3)];
  });
  const ranked = rankGmailCandidates(pools, snippets);
  const first = ranked.slice(0, 62);
  assert.equal(expected.length, 16);
  for (const id of expected) assert.ok(first.includes(id), id);
  assert.ok(first.every(id => !snippets.has(id) || expected.includes(id)));
  assert.equal(ranked.length, new Set(pools.flat()).size);
  assert.ok(first.some(id => id.startsWith("other-" + (pools.length - 1) + "-")));
});

test("website and Stripe invoices remain early when previews are unavailable", () => {
  const required: string[] = [];
  const pools = gmailSearches.map(({query}, i) => {
    const ids = Array.from({length: 100}, (_, j) => i + "-" + j);
    if (query.includes("OpenAI") || query.includes("Anthropic")) required.push(...ids.slice(0, 3));
    return ids;
  });
  const first = rankGmailCandidates(pools, new Map()).slice(0, 62);
  assert.equal(required.length, 12);
  for (const id of required) assert.ok(first.includes(id), id);
});

test("a merchant with only payment text in the body can overlap a separate recent renewal or billing period", () => {
  const generic = gmailSearches.filter(({query}) => query.startsWith("newer_than:2m ") && !query.includes("from:"));
  const payment = generic.find(s => s.query.includes("subject:invoice"));
  assert.ok(payment?.snippets);
  for (const term of ['"amount paid"', '"payment confirmed"', '"successfully charged"', '"تم خصم"', '"استلمنا دفعتك"']) {
    assert.ok(payment.query.includes(term), term);
    assert.ok(!payment.query.includes("subject:" + term), term);
  }
  for (const term of ['"plan renewed"', '"subscription activated"', '"جددنا اشتراكك"', '"تم تفعيل الاشتراك"']) {
    assert.ok(generic.some(({query, snippets}) => snippets && query !== payment.query && query.includes(term)), term);
  }
  const period = generic.find(({query}) => query.includes('"every 4 weeks"'))?.query;
  assert.ok(period);
  assert.match(period, /monthly weekly .*شهري أسبوعي.*\} \{subscription .*receipt .*فاتورة/);
});

test("intersections uncover unfamiliar services below noisy results and preserve known services and stops", () => {
  const expected = ["renewal", "arabic", "scheduled", "monthly", "weekly", "fourWeeks"];
  const snippets = new Map([
    ["api", "Monthly API credits. Payment confirmed."],
    ["shipment", "Order shipped. Amount paid SAR 125."],
    ["promo", "عرض خاص اشترك الآن. تم خصم SAR 10."],
    ["topup", "تم خصم ٢٥ ريال مقابل شحن الرصيد"],
  ]);
  const pools = gmailSearches.map(({query}, i) => {
    const unrelated = Array.from({length: 480}, (_, j) => "unrelated-" + i + "-" + j);
    if (query.includes("subject:invoice")) return [...snippets.keys(), ...unrelated, ...expected];
    if (query.includes('"plan renewed"')) return [...unrelated, "renewal"];
    if (query.includes('"جددنا اشتراكك"')) return [...unrelated, "arabic"];
    if (query.includes('"next payment"')) return [...unrelated, "scheduled"];
    if (query.includes('"every 4 weeks"')) return [...snippets.keys(), ...unrelated, "monthly", "weekly", "fourWeeks"];
    if (query.includes("subscription cancelled")) return ["stop", ...unrelated];
    if (query.includes("Netflix")) return ["netflix", ...unrelated];
    if (query.includes("Shahid")) return ["shahid", ...unrelated];
    if (query.includes("from:openai.com")) return ["chatgpt", ...unrelated];
    if (query.includes("from:anthropic.com")) return ["claude", ...unrelated];
    return unrelated;
  });
  snippets.set("stop", "Your membership has been cancelled");
  snippets.set("arabic", "تم السداد لخدمة نادرة");
  snippets.set("renewal", "Payment confirmed by Rare Service");
  const ranked = rankGmailCandidates(pools, snippets);
  const first = ranked.slice(0, 62);
  for (const id of [...expected, "netflix", "shahid", "chatgpt", "claude"]) assert.ok(first.includes(id), id);
  assert.ok(ranked.indexOf("stop") < 10);
  for (const id of ["api", "shipment", "promo", "topup"]) assert.ok(!first.includes(id), id);
  assert.equal(ranked.length, new Set(pools.flat()).size);
});

test("without previews, recent payment overlaps get a bounded turn before the next merchant", () => {
  const matches = Array.from({length: 50}, (_, i) => "regular-" + i);
  const pools = gmailSearches.map(({query}, i) => {
    const unrelated = Array.from({length: 440}, (_, j) => "unrelated-" + i + "-" + j);
    if (query.includes("subject:invoice")) return ["historical", ...unrelated, ...matches];
    if (query.includes("quarterly")) return [...unrelated, "historical"];
    if (query.includes('"every 4 weeks"')) return [...unrelated, ...matches];
    if (query.includes("Spotify")) return ["spotify", ...unrelated];
    return unrelated;
  });
  const ranked = rankGmailCandidates(pools, new Map());
  const marker = ranked.indexOf("spotify");
  assert.ok(marker >= 0 && marker < 62);
  assert.deepEqual(ranked.slice(0, marker).filter(id => id.startsWith("regular-")), matches.slice(0, 8));
  assert.ok(ranked.indexOf("historical") > marker);
});
