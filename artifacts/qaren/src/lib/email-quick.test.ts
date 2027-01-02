import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";
import { createGmailScan, MailboxError, scanGmail, scanGmailQuick } from "./email-providers";
import { currentEmailSuggestions, emailVerificationTargets, parseEmail, type EmailMessage, type ParsedEmail } from "./email-subscriptions";

const grant = "synthetic-grant";
const account = "tester@example.org";
const signal = new AbortController().signal;
const start = Date.parse("2027-01-02T12:00:00Z");
const resource = (id: string) => ({ id, threadId: "t-" + id });
const message = (id: string) => Response.json({
  id, internalDate: String(Date.parse("2012-06-01T08:00:00Z")),
  payload: { mimeType: "text/plain", body: {
    data: Buffer.from("Netflix monthly subscription renewed. SAR 49. PRIVATE_RECEIPT").toString("base64url"),
  }},
});

function fixture(t: TestContext, matches: string[], fetchBody: (id: string, request: RequestInit) => Response | Promise<Response> = message) {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: start });
  const scan = createGmailScan();
  const messages: EmailMessage[] = [];
  const requests: URL[] = [];
  const reads: string[] = [];
  const options = { scan, onMessage: (mail: EmailMessage) => messages.push(mail) };
  const lists = matches.map(resource);
  const threads = lists.map(({ threadId }) => ({ id: threadId, snippet: "Monthly renewal PRIVATE_SNIPPET" }));
  t.mock.method(globalThis, "fetch", async (href: string, request: RequestInit) => {
    const url = new URL(href);
    requests.push(url);
    if (url.pathname.endsWith("/profile")) return Response.json({ emailAddress: account, messagesTotal: 34129 });
    if (url.pathname.endsWith("/threads")) return Response.json({ threads });
    if (url.pathname.endsWith("/messages")) return Response.json({
      messages: url.searchParams.has("q") ? lists : [...lists, resource("extra")],
    });
    const id = url.pathname.split("/").pop()!;
    reads.push(id);
    return fetchBody(id, request);
  });
  return { options, requests, reads, messages };
}

// Give all fetch microtasks a turn between steps so concurrent reads and abort
// callbacks run in the same order as in the browser, without real delays.
async function advance<T>(t: TestContext, operation: Promise<T>, maxMs = 45000) {
  const deadline = Date.now() + maxMs;
  let settled = false;
  operation.then(() => { settled = true; }, () => { settled = true; });
  while (!settled) {
    await setImmediate();
    if (settled) break;
    assert.ok(Date.now() < deadline, "Exceeded scan time budget");
    t.mock.timers.tick(250);
  }
  return operation;
}

test("quick scan uses time-limited indexed searches, deduplicates and leaves the full scan optional", async t => {
  const { options, requests, reads, messages } = fixture(t, ["old", "old"]);
  const result = await advance(t, scanGmailQuick(grant, signal, options));
  assert.equal(result.quick, "ready");
  assert.equal(result.phase, "priority");
  assert.equal(result.total, 34129);
  assert.equal(result.checked, 1);
  assert.deepEqual(reads, ["old"]);
  assert.equal(messages[0]?.date, "2012-06-01");
  const lists = requests.filter(url => /\/(messages|threads)$/.test(url.pathname));
  assert.ok(lists.some(url => url.pathname.endsWith("/threads")));
  assert.ok(lists.some(url => url.pathname.endsWith("/messages")));
  for (const url of lists) {
    const query = url.searchParams.get("q");
    assert.ok(query);
    assert.match(query, /newer_than:(?:2|13)m/);
    assert.equal(url.searchParams.get("includeSpamTrash"), "false");
  }
  assert.ok(requests.every(url => url.origin === "https://gmail.googleapis.com" && !url.href.includes(grant)));
  assert.doesNotMatch(JSON.stringify(result, (_, v) => v instanceof Set ? [...v] : v), /PRIVATE_|synthetic-grant/);

  await advance(t, scanGmail("another-grant", signal, options), 120000);
  assert.deepEqual(reads, ["old", "extra"]);
  assert.equal(options.scan.checked, 2);
  assert.equal(options.scan.phase, "done");
});

test("overlapping 500-result lists stay within the Gmail quota and never duplicate a full read", async t => {
  const { options, requests, reads } = fixture(t, Array.from({ length: 500 }, (_, i) => String(i)));
  await advance(t, scanGmailQuick(grant, signal, options));
  const cost = requests.reduce((sum, { pathname }) => sum + (pathname.endsWith("/profile") ? 1
    : pathname.endsWith("/messages") ? 5 : pathname.endsWith("/threads") ? 10 : 60), 0);
  assert.ok(cost <= 5400, "Exceeded quick scan quota budget");
  assert.ok(reads.length > 1 && reads.length < 500);
  assert.equal(reads.length, new Set(reads).size);
  assert.equal(options.scan.checked, reads.length);
});

test("blocked reads return partial results within 45 seconds and do not mark unfinished messages as seen", async t => {
  let active = 0;
  const { options, messages } = fixture(t, Array.from({ length: 100 }, (_, i) => String(i)), (id, request) => {
    if (id === "0") return message(id);
    active++;
    return new Promise<Response>((_, reject) => {
      request.signal!.addEventListener("abort", () => { active--; reject(request.signal!.reason); }, { once: true });
    });
  });
  const result = await advance(t, scanGmailQuick(grant, signal, options));
  assert.equal(result.quick, "partial");
  assert.equal(result.checked, 1);
  assert.deepEqual(messages.map(m => m.id), ["0"]);
  assert.deepEqual([...result.seen], ["0"]);
  assert.equal(active, 0);
});

test("revoked Gmail access cannot appear as a successful quick scan with no matches", async t => {
  t.mock.method(globalThis, "fetch", async () => new Response(grant, { status: 401 }));
  const scan = createGmailScan();
  await assert.rejects(scanGmailQuick(grant, signal, { scan, onMessage: () => assert.fail("Unauthorized read") }),
    error => error instanceof MailboxError && !error.message.includes(grant));
  assert.equal(scan.checked, 0);
});

test("user cancellation prevents late quick-scan deliveries and stops new requests", async t => {
  const controller = new AbortController();
  const { options, messages, requests } = fixture(t, ["a", "b", "c"], id => {
    controller.abort();
    return message(id);
  });
  await assert.rejects(advance(t, scanGmailQuick(grant, controller.signal, options)), { name: "AbortError" });
  const count = requests.length;
  t.mock.timers.tick(60000);
  await setImmediate();
  assert.equal(requests.length, count);
  assert.equal(messages.length, 0);
  assert.equal(options.scan.checked, 0);
});

test("rate-limited quick results remain reviewable and do not retain response text", async t => {
  const { options, messages } = fixture(t, ["paid", "blocked"], async id => {
    if (id === "paid") return message(id);
    await setImmediate();
    return new Response("PRIVATE_ERROR_DETAIL", { status: 429, headers: { "Retry-After": "60" } });
  });
  await assert.rejects(advance(t, scanGmailQuick(grant, signal, options)),
    error => error instanceof MailboxError && !error.message.includes("PRIVATE_"));
  assert.equal(options.scan.quick, "partial");
  assert.deepEqual(messages.map(m => m.id), ["paid"]);
  assert.deepEqual([...options.scan.seen], ["paid"]);
  assert.ok(options.scan.cooldown >= start + 60000);
});

test("a malformed search or optional snippet cannot erase matches in other searches", async t => {
  let searches = 0;
  const messages: EmailMessage[] = [];
  const scan = createGmailScan();
  t.mock.method(globalThis, "fetch", async (url: string) => {
    const path = new URL(url).pathname;
    if (path.endsWith("/profile")) return Response.json({emailAddress:account});
    if (path.endsWith("/threads")) return new Response(null, {status:204});
    if (path.endsWith("/messages")) {
      if (++searches === 1) return new Response("not a JSON response");
      return Response.json({messages:[resource("valid")]});
    }
    return message("valid");
  });
  await scanGmailQuick(grant, signal, {scan, onMessage: m => messages.push(m)});
  assert.equal(scan.quick, "partial");
  assert.equal(scan.searches, searches - 1);
  assert.equal(scan.candidates, 1);
  assert.deepEqual(messages.map(m => m.id), ["valid"]);
});

test("service checks find a later cancellation even when the initial search budget is full", async t => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: start });
  const scan = createGmailScan();
  const rows: ParsedEmail[] = [];
  const reads: string[] = [];
  const checks: string[] = [];
  const discovery = ["paid", "annual", "reminder", ...Array.from({length: 100}, (_, i) => "other" + i)].map(resource);
  const today = "2027-01-02";
  t.mock.method(globalThis, "fetch", async (href: string) => {
    const url = new URL(href);
    if (url.pathname.endsWith("/profile")) return Response.json({emailAddress: account, messagesTotal: 34129});
    if (url.pathname.endsWith("/threads")) return Response.json({threads: []});
    if (url.pathname.endsWith("/messages")) {
      const query = url.searchParams.get("q")!;
      if (url.searchParams.get("maxResults") !== "5") return Response.json({messages: discovery});
      checks.push(query);
      assert.equal(url.searchParams.get("includeSpamTrash"), "false");
      if (query.includes('"dropbox"') && query.includes("renewed")) {
        return Response.json({messages: [resource("renewal")]});
      }
      if (query.includes('"netflix"') && query.includes("cancelled")) {
        return Response.json({messages: [resource("stopped"), resource("paid")]});
      }
      return Response.json({messages: [resource(query.includes('"spotify"') ? "annual" : "paid")]});
    }
    const id = url.pathname.split("/").at(-1)!;
    reads.push(id);
    const [when, text]: [string, string] = id === "stopped" ? ["2027-01-02T08:00:00Z", "Your Netflix membership has been cancelled."]
      : id === "paid" ? ["2027-01-01T10:00:00Z", "Your Netflix monthly subscription renewed. Paid SAR 49."]
      : id === "reminder" ? ["2026-12-12T10:00:00Z", "Your monthly Dropbox subscription renewal reminder."]
      : id === "renewal" ? ["2026-12-28T10:00:00Z", "Your Dropbox subscription renewed. Paid SAR 40 monthly."]
      : id === "annual" ? ["2026-09-10T12:00:00Z", "Your Spotify annual subscription renewed. Paid SAR 299."]
      : ["2027-01-01T10:00:00Z", "Unrelated message"];
    return Response.json({id, internalDate:String(Date.parse(when)),payload:{
      mimeType:"text/plain", body:{data:Buffer.from(text).toString("base64url")},
    }});
  });
  const before: (string | null)[] = [];
  await advance(t, scanGmailQuick(grant, signal, {
    scan,
    onMessage(mail) { rows.push(parseEmail(mail, today)); },
    verificationTargets() {
      const items = currentEmailSuggestions(rows, today);
      before.push(...items.map(item => item.serviceId));
      return emailVerificationTargets(rows, today);
    },
  }));
  assert.deepEqual(before.sort(), ["netflix", "spotify"]);
  assert.ok(checks.some(q => q.includes('"netflix"') && q.includes("newer_than:2m") && q.includes("cancelled")));
  assert.ok(checks.some(q => q.includes('"spotify"') && q.includes("newer_than:13m") && q.includes("cancelled")));
  assert.ok(reads.includes("stopped"));
  assert.ok(reads.includes("renewal"));
  assert.equal(reads.length, new Set(reads).size);
  assert.ok(reads.length < discovery.length);
  assert.equal(scan.quick, "ready");
  assert.deepEqual(currentEmailSuggestions(rows, today).map(item => item.name), ["Dropbox", "Spotify"]);
});

test("an isolated payment triggers a pair search, never a recommendation on its own", async t => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: start });
  const scan = createGmailScan();
  const rows: ParsedEmail[] = [];
  const checks: string[] = [];
  const today = "2027-01-02";
  const discovery = ["fresh", "order", "stale", "due", "card", "offer"];
  t.mock.method(globalThis, "fetch", async (href: string) => {
    const url = new URL(href);
    if (url.pathname.endsWith("/profile")) return Response.json({emailAddress: account});
    if (url.pathname.endsWith("/threads")) return Response.json({threads: []});
    if (url.pathname.endsWith("/messages")) {
      if (url.searchParams.get("maxResults") !== "5") return Response.json({messages: discovery.map(resource)});
      const query = url.searchParams.get("q")!;
      checks.push(query);
      return Response.json({messages:query.includes("from:orbit") && query.includes("renewed") ? [resource("prior")] : []});
    }
    const id = url.pathname.split("/").at(-1)!;
    const date = id === "prior" ? "2026-12-01" : id === "stale" ? "2026-11-20" : "2027-01-01";
    const merchant = ["prior","fresh"].includes(id) ? "orbit" : id;
    const text = id === "order" ? "Payment received. Your shipment and order number. SAR 48." :
      id === "offer" ? "Payment received. Discount promo code. SAR 48." :
      id === "due" ? "Invoice amount due. SAR 48." :
      id === "card" ? "Payment received. Reference only." : "Payment received SAR 48.";
    return Response.json({id, internalDate:String(Date.parse(date)),payload:{mimeType:"text/plain",
      headers:[{name:"From",value:"billing@" + merchant + ".example"}],body:{data:Buffer.from(text).toString("base64url")}}});
  });
  await advance(t, scanGmailQuick(grant, signal, {
    scan, onMessage(mail) { rows.push(parseEmail(mail, today)); },
    verificationTargets() {
      assert.deepEqual(currentEmailSuggestions(rows, today), []);
      const targets = emailVerificationTargets(rows, today);
      assert.deepEqual(targets,[{name:"Orbit",serviceId:null,cycle:null,priority:"pair"}]);
      return targets;
    },
  }));
  assert.equal(checks.length, 2);
  assert.ok(checks.every(query => query.includes("newer_than:2m") && !/@|SAR|48/.test(query)));
  assert.deepEqual(currentEmailSuggestions(rows, today).map(r=>[r.name, r.cycle, r.basis]), [["Orbit","monthly","recurring"]]);
});
