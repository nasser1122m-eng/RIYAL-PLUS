import test, { type TestContext } from "node:test";
import { setImmediate } from "node:timers/promises";
import assert from "node:assert/strict";
import { createGmailScan, MailboxError, scanGmail } from "./email-providers";
import type { EmailMessage } from "./email-subscriptions";

const gmail = "https://gmail.googleapis.com/gmail/v1/users/me";
const date = "2026-01-31T22:05:00Z";
const account = "customer@example.com";
const key = "fake-token";
const signal = new AbortController().signal;
const body = (text: string) => ({ data: Buffer.from(text).toString("base64url") });
const msg = (id: string, payload: object) => Response.json({ id, internalDate: String(Date.parse(date)), payload });

function capture() {
  const messages: EmailMessage[] = [];
  return { messages, scan: createGmailScan(), onMessage: (mail: EmailMessage) => messages.push(mail) };
}

// Drive the real retry and pacing paths without waiting minutes for the test mailbox.
async function advance<T>(t: TestContext, operation: Promise<T>) {
  let done = false;
  operation.then(() => { done = true; }, () => { done = true; });
  for (let i = 0; !done && i < 2000; i++) {
    await setImmediate();
    if (!done) t.mock.timers.tick(1000);
  }
  assert.ok(done, "Scan made no progress in simulated time");
  return operation;
}

test("Gmail scans relevant pages, prefers Arabic plain text, skips attachments and messages removed mid-scan", async t => {
  const progress: number[] = [];
  const calls: string[] = [];
  const options: RequestInit[] = [];
  t.mock.method(globalThis, "fetch", async (href: string, request: RequestInit) => {
    calls.push(href);
    options.push(request);
    const url = new URL(href);
    const path = url.origin + url.pathname;
    if (path === gmail + "/profile") return Response.json({ emailAddress: account.toUpperCase() });
    if (path === gmail + "/messages") {
      if (url.searchParams.get("pageToken") === "next") return Response.json({ messages: [{ id: "a" }, { id: "c" }] });
      return Response.json({ messages: [{ id: "a" }, { id: "b" }], nextPageToken: "next" });
    }
    if (path === gmail + "/messages/a") return msg("a", {
      headers: [{ name: "Subject", value: "تجديد الاشتراك" }, { name: "FROM", value: "Sender <demo@example.org>" }],
      mimeType: "multipart/mixed", parts: [
        { mimeType: "multipart/alternative", parts: [
          { mimeType: "text/html", body: body("<b>ignore HTML alternative</b>") },
          { mimeType: "text/plain", body: body("التجديد الشهري ٣٥ ريال") },
        ] },
        { filename: "receipt.txt", mimeType: "text/plain", body: body("ignore file") },
        { headers: [{ name: "Content-Disposition", value: "attachment" }], mimeType: "text/plain", body: body("ignore attachment") },
        { mimeType: "text/plain", body: { attachmentId: "never-retrieve" } },
      ],
    });
    if (path === gmail + "/messages/b") return new Response(null, { status: 404 });
    return msg("c", { mimeType: "text/html", body: body('<p>Renewed &amp; paid</p><img src="https://bad.example/tracker">') });
  });
  const collected = capture();
  const result = await scanGmail(key, signal, { ...collected, onProgress: p => progress.push(p.checked + p.skipped) });
  assert.equal(result.account, account);
  assert.equal(result.skipped, 1);
  assert.equal(result.phase, "done");
  assert.equal(result.checked, 2);
  assert.deepEqual([...new Set(progress)], [0, 1, 2, 3]);
  assert.deepEqual(collected.messages.find(m => m.id === "a"), {
    id: "a", account, from: "Sender <demo@example.org>", subject: "تجديد الاشتراك",
    date: "2026-02-01", receivedAt: Date.parse(date), text: "التجديد الشهري ٣٥ ريال",
  });
  assert.equal(collected.messages.find(m => m.id === "c")?.text, "Renewed & paid");
  assert.equal(calls.length, 8);
  assert.ok(calls.every(url => url.startsWith(gmail + "/") && !url.includes(key) && !url.includes("attachments")));
  const query = new URL(calls[1]!).searchParams.get("q")!;
  assert.match(query, /subject:اشتراك/);
  assert.match(query, /subject:renewal/);
  assert.doesNotMatch(query, /before:|after:|newer|older/);
  assert.ok(calls.some(href => href.startsWith(gmail + "/messages?") && !new URL(href).searchParams.has("q")));
  for (const request of options) {
    assert.equal(new Headers(request.headers).get("Authorization"), "Bearer " + key);
    assert.equal(request.redirect, "error");
    assert.equal(request.credentials, "omit");
    assert.equal(request.cache, "no-store");
    assert.equal(request.referrerPolicy, "no-referrer");
    assert.equal(request.body, undefined);
  }
});

test("two Gmail accounts keep their own messages even when IDs match", async t => {
  t.mock.method(globalThis, "fetch", async (url: string, request: RequestInit) => {
    const first = new Headers(request.headers).get("Authorization") === "Bearer " + key;
    if (url.startsWith(gmail + "/profile")) return Response.json({ emailAddress: first ? account : "work@example.com" });
    if (url.startsWith(gmail + "/messages?")) return Response.json({ messages: [{ id: "shared" }] });
    return msg("shared", { mimeType: "text/plain", body: body(first ? "Personal" : "Work") });
  });
  const scans = [capture(), capture()];
  await Promise.all([key, "other-key"].map((token, i) => scanGmail(token, signal, scans[i]!)));
  assert.deepEqual(scans.flatMap(scan => scan.messages.map(m => [m.account, m.text])), [
    [account, "Personal"], ["work@example.com", "Work"],
  ]);
});

test("historical Gmail messages have no date cutoff and use the correct Riyadh day", async t => {
  const dates = ["2008-01-31T20:59:59Z", "2025-01-31T21:00:00Z", "2026-02-28T20:59:59Z", "2026-02-28T21:00:00Z"];
  t.mock.method(globalThis, "fetch", async (url: string) => {
    if (url.startsWith(gmail + "/profile")) return Response.json({ emailAddress: account });
    if (url.startsWith(gmail + "/messages?")) return Response.json({ messages: dates.map((_, i) => ({ id: String(i) })) });
    const id = new URL(url).pathname.split("/").pop()!;
    return Response.json({ id, internalDate: String(Date.parse(dates[Number(id)]!)),
      payload: { mimeType: "text/plain", body: body("Renewal") } });
  });
  const result = capture();
  await scanGmail(key, signal, result);
  assert.deepEqual(result.messages.map(m => m.date), ["2008-01-31", "2025-02-01", "2026-02-28", "2026-03-01"]);
  assert.equal(result.scan.skipped, 0);
});

test("Gmail extracts text without rendering resources, script, style or attribute content", async t => {
  const html = '<!DOCTYPE html><html><head><style>script</style></head><body><!--secret--><img src="https://attack.example" alt="hidden > text"><script>window.evil()</script><style>evil</style><p>Net<b>flix</b>&nbsp;&amp; &#x0634;</p><table><tr><td>SAR</td><td>&#51;0</td></tr></table></body></html>';
  const parts = [html, "body<script>unclosed", "x".repeat(50000)];
  t.mock.method(globalThis, "fetch", async (url: string) => {
    if (url.startsWith(gmail + "/profile")) return Response.json({ emailAddress: account });
    if (url.startsWith(gmail + "/messages?")) return Response.json({ messages: parts.map((_, i) => ({ id: String(i) })) });
    const id = new URL(url).pathname.split("/").pop()!;
    return msg(id, { mimeType: "text/html", body: body(parts[Number(id)]!) });
  });
  const result = capture();
  await scanGmail(key, signal, result);
  assert.deepEqual(result.messages.map(m => m.text), ["Netflix & ش\nSAR 30", "body", "x".repeat(30000)]);
});

test("Gmail prioritizes receipts then reads 560 same-day emails across 14 unrestricted pages exactly once", async t => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: Date.parse(date) });
  const lists: URL[] = [];
  const reads: string[] = [];
  const times: number[] = [];
  const scan = createGmailScan();
  const deliveries: string[] = [];
  const phases = new Set<string>();
  t.mock.method(globalThis, "fetch", async (href: string) => {
    const url = new URL(href);
    if (href.startsWith(gmail + "/profile")) return Response.json({ emailAddress: account, messagesTotal: 560 });
    if (href.startsWith(gmail + "/messages?")) {
      lists.push(url);
      if (url.searchParams.has("q")) {
        return Response.json({ messages: [{ id: "559" }, { id: "0" }, { id: "559" }] });
      }
      const index = Number(url.searchParams.get("pageToken") ?? 0);
      const messages = Array.from({ length: 40 }, (_, i) => ({ id: String(40 * index + i) }));
      if (index > 0) messages.unshift({ id: String(40 * index - 1) });
      return Response.json({ messages, nextPageToken: index < 13 ? String(index + 1) : undefined });
    }
    const id = url.pathname.split("/").pop()!;
    reads.push(id);
    times.push(Date.now());
    return msg(id, { mimeType: "text/plain", body: body("PRIVATE_MESSAGE_TEXT"),
      headers: [{ name: "Subject", value: "PRIVATE_SUBJECT" }] });
  });
  await advance(t, scanGmail(key, signal, {
    scan, onMessage: mail => deliveries.push(mail.id), onProgress: p => phases.add(p.phase),
  }));
  assert.deepEqual([...phases], ["priority", "all", "done"]);
  assert.equal(lists.length, 15);
  assert.ok(lists[0]!.searchParams.has("q"));
  assert.ok(lists.slice(1).every(url => !url.searchParams.has("q")));
  assert.ok(lists.every(url => url.searchParams.get("includeSpamTrash") === "true"));
  assert.ok(lists.every(url => url.searchParams.get("maxResults") === "500"));
  assert.deepEqual(reads.slice(0, 2), ["559", "0"]);
  assert.equal(reads.length, 560);
  assert.equal(new Set(reads).size, 560);
  assert.equal(deliveries.length, 560);
  assert.deepEqual(new Set(deliveries), new Set(Array.from({ length: 560 }, (_, i) => String(i))));
  assert.equal(scan.checked, scan.total);
  assert.equal(scan.skipped, 0);
  assert.equal(scan.seen.size, 0);
  assert.doesNotMatch(JSON.stringify(scan), /PRIVATE_|fake-token/);
  // Never use all 6,000 quota units on message bodies within a minute.
  for (let i = 99; i < times.length; i++) assert.ok(times[i]! - times[i - 99]! >= 60000);
});

test("pausing mid-page keeps delivered IDs, checks the account on resume and drops no messages", async t => {
  const state = capture();
  const pause = new AbortController();
  const reads: string[] = [];
  let current = account;
  const tokens: (string | null)[] = [];
  t.mock.method(globalThis, "fetch", async (href: string) => {
    if (href.startsWith(gmail + "/profile")) return Response.json({ emailAddress: current });
    if (href.startsWith(gmail + "/messages?")) {
      const params = new URL(href).searchParams;
      if (params.has("q")) return Response.json({});
      const token = params.get("pageToken");
      tokens.push(token);
      return Response.json(token ? { messages: [{ id: "b" }, { id: "c" }, { id: "d" }, { id: "e" }, { id: "f" }] }
        : { messages: [{ id: "a" }], nextPageToken: "page2" });
    }
    const id = new URL(href).pathname.split("/").pop()!;
    reads.push(id);
    return msg(id, { mimeType: "text/plain", body: body("PRIVATE_TEXT") });
  });
  await assert.rejects(scanGmail(key, pause.signal, {
    ...state, onProgress: p => { if (p.checked === 5) pause.abort(); },
  }), { name: "AbortError" });
  assert.equal(state.scan.phase, "all");
  assert.equal(state.scan.pageToken, "page2");
  assert.doesNotMatch(JSON.stringify(state.scan, (_, value) => value instanceof Set ? [...value] : value), /PRIVATE_TEXT|fake-token/);
  current = "other@example.com";
  await assert.rejects(scanGmail("different-token", signal, state), /نفس حساب/);
  assert.deepEqual(tokens, [null, "page2"]);
  assert.equal(reads.length, 5);
  current = account;
  await scanGmail("fresh-token", signal, state);
  assert.deepEqual(tokens, [null, "page2", "page2"]);
  assert.deepEqual(reads.sort(), ["a", "b", "c", "d", "e", "f"]);
  assert.deepEqual(state.messages.map(m => m.id).sort(), reads);
  assert.equal(state.scan.checked, 6);
  assert.equal(state.scan.phase, "done");
});

test("expired Google access midway through a page leaves successful reads available for a fresh grant", async t => {
  const state = capture();
  const ids: string[] = [];
  t.mock.method(globalThis, "fetch", async (href: string, options: RequestInit) => {
    if (href.startsWith(gmail + "/profile")) return Response.json({ emailAddress: account });
    if (href.startsWith(gmail + "/messages?")) return Response.json({ messages: [{ id: "a" }, { id: "b" }] });
    const id = new URL(href).pathname.split("/").pop()!;
    ids.push(id);
    if (id === "a" && new Headers(options.headers).get("Authorization") === "Bearer " + key) {
      return new Response(key, { status: 401 });
    }
    return msg(id, { mimeType: "text/plain", body: body("renewal") });
  });
  await assert.rejects(scanGmail(key, signal, state), /أعد ربط/);
  assert.equal(state.scan.checked, 1);
  assert.deepEqual(state.messages.map(m => m.id), ["b"]);
  await scanGmail("fresh-token", signal, state);
  assert.equal(state.scan.phase, "done");
  assert.deepEqual(ids.sort(), ["a", "a", "b"]);
  assert.deepEqual(state.messages.map(m => m.id).sort(), ["a", "b"]);
});

test("an expired page token restarts enumeration without rereading processed mail", async t => {
  let attempts = 0;
  const ids: string[] = [];
  t.mock.method(globalThis, "fetch", async (url: string) => {
    if (url.startsWith(gmail + "/profile")) return Response.json({ emailAddress: account });
    if (url.startsWith(gmail + "/messages?")) {
      if (new URL(url).searchParams.has("q")) return Response.json({});
      attempts++;
      if (attempts === 1) return Response.json({ messages: [{ id: "a" }], nextPageToken: "stale"});
      if (attempts === 2) return new Response(null, { status: 400 });
      return Response.json({ messages: [{ id: "a" }, { id: "b" }] });
    }
    const id = new URL(url).pathname.split("/").pop()!;
    ids.push(id);
    return msg(id, { mimeType: "text/plain", body: body("renewal") });
  });
  const scan = await scanGmail(key, signal, capture());
  assert.deepEqual(ids, ["a", "b"]);
  assert.equal(scan.phase, "done");
});

test("repeated opaque page tokens never redirect, hang, or mark an incomplete scan done", async t => {
  const opaque = "https://bad.example/token?skip=1&fields=extra";
  const urls: URL[] = [];
  t.mock.method(globalThis, "fetch", async (href: string) => {
    if (href.startsWith(gmail + "/profile")) return Response.json({ emailAddress: account });
    urls.push(new URL(href));
    if (urls.length > 8) return new Response(null, { status: 401 });
    return Response.json({ nextPageToken: opaque });
  });
  const state = capture();
  await assert.rejects(scanGmail(key, signal, state), /قبل اكتمال/);
  assert.equal(state.scan.phase, "all");
  assert.ok(urls.every(url => url.origin + url.pathname === gmail + "/messages"));
  assert.ok(urls.some(url => url.searchParams.get("pageToken") === opaque));
  assert.ok(urls.every(url => url.searchParams.get("fields") !== "extra"));
});

test("Gmail rejects unsafe message IDs before requesting any message", async t => {
  const calls: string[] = [];
  t.mock.method(globalThis, "fetch", async (url: string) => {
    calls.push(url);
    if (url.startsWith(gmail + "/profile")) return Response.json({ emailAddress: account });
    return Response.json({ messages: [{ id: "../profile" }, { id: "?unsafe" }] });
  });
  await assert.rejects(scanGmail(key, signal, capture()), MailboxError);
  assert.equal(calls.length, 2);
});

test("temporary Gmail errors respect Retry-After and exponential backoff, then deliver once", async t => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: Date.parse(date) });
  const times: number[] = [];
  const waits: number[] = [];
  t.mock.method(globalThis, "fetch", async (url: string) => {
    if (url.startsWith(gmail + "/profile")) return Response.json({ emailAddress: account });
    if (url.startsWith(gmail + "/messages?")) return Response.json({ messages: [{ id: "1" }] });
    times.push(Date.now());
    if (times.length === 1) return new Response(key, { status: 429, headers: { "Retry-After": "7" } });
    if (times.length === 2) return Response.json({
      error: {message: key, errors: [{ reason: "userRateLimitExceeded" }]},
    }, { status: 403 });
    if (times.length === 3) return new Response(key, { status: 503 });
    if (times.length === 4) throw new Error(key);
    return msg("1", { mimeType: "text/plain", body: body("Renewal") });
  });
  const state = capture();
  await advance(t, scanGmail(key, signal, {
    ...state, onProgress: p => { if (p.waitUntil) waits.push(p.waitUntil); },
  }));
  assert.equal(waits.length, 4);
  assert.equal(times.length, 5);
  for (const [i, min] of [7000, 2000, 4000, 8000].entries()) assert.ok(times[i + 1]! - times[i]! >= min);
  assert.equal(state.messages.length, 1);
  assert.equal(state.scan.phase, "done");
});

test("permanent failures do not leak provider details, and abort stops retries immediately", async t => {
  let status = 401;
  let calls = 0;
  const controller = new AbortController();
  t.mock.method(globalThis, "fetch", async () => {
    calls++;
    return new Response(key, { status });
  });
  for (status of [401, 403]) {
    await assert.rejects(scanGmail(key, signal, capture()), err =>
      err instanceof MailboxError && /أعد ربط/.test(err.message) && !err.message.includes(key));
  }
  assert.equal(calls, 2);
  status = 429;
  await assert.rejects(scanGmail(key, controller.signal, {
    ...capture(), onProgress: p => { if (p.waitUntil) controller.abort(); },
  }), { name: "AbortError" });
  await assert.rejects(scanGmail(key, controller.signal, capture()), { name: "AbortError" });
  assert.equal(calls, 3);
});

test("billing details survive an empty or generic text alternative without loading attachments or tracking pixels", async t => {
  const received = capture();
  t.mock.method(globalThis, "fetch", async (href: string) => {
    assert.ok(!href.includes("tracking") && !href.includes("/attachments"));
    const url = new URL(href);
    if (url.pathname.endsWith("/profile")) return Response.json({ emailAddress: account });
    if (url.pathname.endsWith("/messages")) return Response.json({ messages: [{ id: "stripe" }] });
    return msg("stripe", { mimeType: "multipart/mixed", parts: [
      { mimeType: "multipart/alternative", parts: [
        { mimeType: "text/plain", body: body("Receipt attached. View your receipt online.") },
        { mimeType: "text/html", body: body('<table><tr><td>ChatGPT Plus</td><td>Subscription</td></tr></table><p>Amount paid &dollar;20.00</p><img src="https://tracking.invalid">') },
      ] },
      { mimeType: "text/plain", filename: "statement.txt", body: body("Payment failed. Unrelated.") },
      { mimeType: "application/pdf", body: { attachmentId: "unopened" } },
    ] });
  });
  await scanGmail(key, signal, received);
  assert.equal(received.messages.length, 1);
  assert.match(received.messages[0]!.text, /ChatGPT Plus\s+Subscription\s+Amount paid \$20.00/);
  assert.doesNotMatch(received.messages[0]!.text, /tracking|attached|Unrelated/);
});
