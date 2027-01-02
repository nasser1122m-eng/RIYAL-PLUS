import { test, expect } from "@playwright/test";

// Intercept all Google endpoints before navigation. Even a configured local build
// must never contact a real mailbox during these tests.
test.beforeEach(async ({page}) => {
  await page.route("**/api/**", route => route.fulfill({status:204}));
  await page.route("https://accounts.google.com/**", route => route.fulfill({
    contentType:"application/javascript",
    body: [
      "let connection = 0;",
      "window.google = {accounts:{oauth2:{initTokenClient(options) {",
      " return {requestAccessToken() {",
      "  if (options.prompt !== 'select_account' || options.include_granted_scopes !== false ||",
      "      options.scope !== 'https://www.googleapis.com/auth/gmail.readonly') throw new Error('Unexpected consent');",
      "  options.callback({access_token:'fake-token-'+(++connection),scope:options.scope});",
      " }};",
      "}}}};",
    ].join("\n"),
  }));
  await page.route("https://gmail.googleapis.com/**", async route => {
    const url = new URL(route.request().url());
    const auth = route.request().headers().authorization;
    expect(auth).toMatch(/^Bearer fake-token-\d+$/);
    expect(route.request().method()).toBe("GET");
    const first = auth.endsWith("-1");
    let json: unknown;
    if (url.pathname.endsWith("/profile")) json = {emailAddress: first ? "home@example.org" : "work@example.org"};
    else if (url.pathname.endsWith("/threads")) json = {threads:[]};
    else if (url.pathname.endsWith("/messages")) json = {messages:[{id:"1"},{id:"2"},{id:"3"}]};
    else {
      const id = url.pathname.split("/").at(-1);
      const text = id === "1" ? "Your Netflix monthly subscription renewed. Total SAR 49" :
        id === "2" ? "Your Spotify subscription has been cancelled." :
        first ? "تم تجديد اشتراكك في شاهد VIP الشهري بمبلغ ٥٤٫٩٩ ريال سعودي." :
          "Your ChatGPT Plus monthly subscription renewed. Total $19.99.";
      json = {id, internalDate: String(Date.now()), payload: {mimeType:"text/plain",
        headers: [{name:"Subject",value:"Subscription"}],
        body:{data:Buffer.from(text+" PRIVATE_TEST_RECEIPT").toString("base64url")}}};
    }
    await route.fulfill({json});
  });
  await page.goto("/app/start");
  await page.getByTestId("skip-name").click();
  await page.getByTestId("spend-dining").fill("360");
  await page.getByTestId("next").click();
  await page.getByTestId("no-cards").click();
  await page.getByTestId("email-import").click();
});

test("Gmail is the only discovery method and missing setup is explicit", async ({page}) => {
  const dialog = page.getByTestId("email-dialog");
  await expect(dialog.getByTestId("gmail-connect")).toBeVisible();
  await expect(dialog.locator("input[type=file], textarea")).toHaveCount(0);
  await expect(dialog).not.toContainText(/Outlook|Microsoft/);
  if (await dialog.getByText("ربط Gmail غير مفعّل حاليًا.").count()) {
    await expect(dialog.getByTestId("gmail-connect")).toBeDisabled();
  } else await expect(dialog.getByTestId("gmail-connect")).toBeEnabled();
});

test("two Gmail accounts merge, retain selections and save only reviewed details", async ({page}) => {
  const byId = (id: string) => page.getByTestId(id);
  const dialog = byId("email-dialog");
  await expect(byId("gmail-connect")).toBeVisible();
  test.skip(!!await dialog.getByText("ربط Gmail غير مفعّل حاليًا.").count(), "Requires the test build with a dummy Google client ID");
  const outbound: string[] = [];
  page.on("request", r => { if (r.url().includes("/api/")) outbound.push(r.url(), r.postData() || ""); });
  await byId("gmail-connect").click();
  await expect(byId("email-result")).toHaveCount(2);
  await expect(dialog).toContainText("54.99");
  await expect(byId("email-save")).toBeDisabled();
  await expect(dialog).not.toContainText("Spotify");
  await expect(byId("gmail-exclusions")).toContainText("استبعدنا 1");
  await expect(dialog).toContainText("اشتراكات يُرجّح أنها نشطة (2)");
  await page.getByRole("checkbox",{name:"أضف Netflix"}).check();
  await byId("email-amount").fill("42.50");
  await byId("gmail-connect").click();
  await expect(byId("email-result")).toHaveCount(3);
  await expect(dialog).toContainText("work@example.org");
  await expect(dialog).toContainText("home@example.org");
  await expect(byId("email-amount")).toHaveValue("42.50");
  await page.getByRole("button",{name:"احذف نتائج home@example.org"}).click();
  await expect(byId("email-result")).toHaveCount(2);
  await expect(dialog).not.toContainText("home@example.org");
  expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  await byId("email-save").click();
  await expect(byId("picked-subs")).toContainText("Netflix");
  await expect(byId("picked-subs")).not.toContainText(/شاهد|Spotify|ChatGPT/);
  const persisted = await page.evaluate(() => JSON.stringify([sessionStorage,localStorage]));
  expect(persisted).not.toMatch(/PRIVATE_TEST_RECEIPT|example.org|Spotify|شاهد|fake-token/);
  expect(outbound.join(" ")).not.toMatch(/PRIVATE_TEST_RECEIPT|example.org|spotify|netflix|fake-token/i);
  await byId("email-import").click();
  await byId("gmail-connect").click();
  await expect(page.getByRole("checkbox",{name:"أضف Netflix"})).toBeDisabled();
  await expect(dialog).not.toContainText("home@example.org");
});

test("full history resumes on the right account, even for unrelated subjects and old receipts", async ({page}) => {
  const dialog = page.getByTestId("email-dialog");
  test.skip(!!await dialog.getByText("ربط Gmail غير مفعّل حاليًا.").count(), "Requires configured mock Google ID");
  const byId = (id: string) => dialog.getByTestId(id);
  const fetched: string[] = [];
  await page.route("https://gmail.googleapis.com/**", async route => {
    const url = new URL(route.request().url());
    const grant = route.request().headers().authorization;
    if (url.pathname.endsWith("/profile")) {
      return route.fulfill({json:{emailAddress:grant.endsWith("-2") ? "other@example.org" : "home@example.org", messagesTotal:2}});
    }
    if (url.pathname.endsWith("/threads")) return route.fulfill({json:{threads:[]}});
    if (url.pathname.endsWith("/messages")) {
      expect(url.searchParams.get("includeSpamTrash")).toBe(grant.endsWith("-1") ? "false" : "true");
      if (url.searchParams.has("q")) return route.fulfill({json:{messages:[{id:"recent"}]}});
      expect(grant.endsWith("-1")).toBe(false);
      expect(grant.endsWith("-3")).toBe(true);
      return route.fulfill({json:{messages:[{id:"recent"},{id:"old"}]}});
    }
    const id = url.pathname.split("/").at(-1)!;
    fetched.push(id);
    const old = id === "old";
    const text = old ? "Spotify monthly subscription renewed for SAR 29" : "Netflix monthly subscription renewed for SAR 49";
    return route.fulfill({json:{id, internalDate:String(old ? Date.parse("2015-01-12") : Date.now()),
      payload:{mimeType:"text/plain",headers:[{name:"Subject",value:"Thank you"}],body:{data:Buffer.from(text).toString("base64url")}}}});
  });
  await byId("gmail-connect").click();
  await expect(byId("gmail-summary")).toContainText("فحص سريع");
  await expect(byId("gmail-resume")).toContainText("فحص شامل");
  await expect(byId("email-result")).toHaveCount(1);
  await byId("gmail-resume").click();
  await expect(dialog).toContainText("اختر نفس حساب Google");
  await expect(dialog).not.toContainText("other@example.org");
  await byId("gmail-resume").click();
  await expect(dialog).toContainText("انتهى الفحص");
  await expect(byId("email-result")).toHaveCount(1);
  await expect(dialog).not.toContainText(/2015-01-12|Spotify/);
  await expect(byId("gmail-resume")).toHaveCount(0);
  expect(fetched).toEqual(["recent", "old"]);
});

test("web billing separates a paid Claude receipt from a ChatGPT plan notice needing confirmation", async ({page}) => {
  const dialog = page.getByTestId("email-dialog");
  test.skip(!!await dialog.getByText("ربط Gmail غير مفعّل حاليًا.").count(), "Requires configured mock Google ID");
  const messages = [
    ["OpenAI <noreply@tm.openai.com>", "Your ChatGPT Plus subscription", "Monthly plan. Next billing date is shown in your payment settings. Cancel any time."],
    ["Anthropic <billing@anthropic.com>", "Your receipt from Anthropic, PBC", "Claude Pro. Amount paid $20.00."],
    ["OpenAI <billing@openai.com>", "Your receipt from OpenAI", "API credits. Total paid $100."],
  ];
  await page.route("https://gmail.googleapis.com/**", async route => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith("/profile")) return route.fulfill({json:{emailAddress:"test@example.org"}});
    if (url.pathname.endsWith("/threads")) return route.fulfill({json:{threads:[]}});
    if (url.pathname.endsWith("/messages")) {
      const q = url.searchParams.get("q") ?? "";
      const ids = q.includes("from:openai.com") ? ["0","2"] : q.includes("from:anthropic.com") ? ["1"] : [];
      return route.fulfill({json:{messages:ids.map(id => ({id}))}});
    }
    const id = url.pathname.split("/").at(-1)!;
    const [from,subject,text] = messages[Number(id)]!;
    return route.fulfill({json:{id,internalDate:String(Date.now()),payload:{mimeType:"text/plain",
      headers:[{name:"Subject",value:subject},{name:"From",value:from}],body:{data:Buffer.from(text!).toString("base64url")}}}});
  });
  await dialog.getByTestId("gmail-connect").click();
  await expect(dialog.getByTestId("email-result")).toHaveCount(2);
  await expect(dialog).toContainText("اشتراكات يُرجّح أنها نشطة (1)");
  await expect(dialog.getByTestId("email-confirm")).toContainText("ChatGPT");
  await expect(dialog.getByTestId("email-confirm")).not.toContainText("Claude");
  await expect(dialog).toContainText("20 USD");
  await expect(dialog).not.toContainText("100 USD");
  await expect(dialog.getByTestId("email-save")).toBeDisabled();
  await expect(dialog.getByRole("checkbox",{name:"أضف ChatGPT"})).not.toBeChecked();
});

test("calendar imports only a reviewed monthly charge and its stated renewal", async ({page}) => {
  // This is a fresh Playwright guest session. Go straight to the unlocked calendar.
  await page.clock.setFixedTime(new Date("2027-04-15T12:00:00Z"));
  await page.evaluate(() => {
    sessionStorage.setItem("rp5.seen", String(Date.now()));
    sessionStorage.setItem("rp5.me", JSON.stringify({journey:{unlocked:true}}));
  });
  const messages = [
    ["Your OpenAI receipt", "ChatGPT Plus subscription. Total paid SAR 80.", "2027-03-24"],
    ["ChatGPT Plus monthly subscription", "Next payment on April 24, 2027. SAR 80.", "2027-04-14"],
  ] as const;
  let calls = 0;
  await page.route("https://gmail.googleapis.com/**", async route => {
    calls++;
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/profile")) return route.fulfill({json:{emailAddress:"mock@example.invalid",messagesTotal:2}});
    if (path.endsWith("/threads")) return route.fulfill({json:{threads:[]}});
    if (path.endsWith("/messages")) return route.fulfill({json:{messages:[{id:"1"},{id:"0"}]}});
    const id = path.split("/").at(-1)!;
    const [subject, text, date] = messages[Number(id)]!;
    return route.fulfill({json:{id, internalDate:String(Date.parse(date + "T12:00:00Z")),
      payload:{mimeType:"text/plain", headers:[
        {name:"Subject",value:subject}, {name:"From",value:"OpenAI <billing@openai.com>"},
      ],body:{data:Buffer.from(text).toString("base64url")}}}});
  });
  await page.goto("/app/subscriptions");
  const calendar = page.getByTestId("pay-calendar");
  const day = (iso: string) => calendar.locator('[data-iso="' + iso + '"]');
  await expect(calendar.getByTestId("email-import")).toBeVisible();
  await expect(page.getByTestId("email-import")).toHaveCount(1);
  await expect(day("2027-04-24")).toHaveAttribute("data-count","0");
  await calendar.getByTestId("email-import").click();
  const dialog = page.getByTestId("email-dialog");
  await expect(dialog).toBeVisible();
  expect(calls).toBe(0);
  test.skip(!!await dialog.getByText("ربط Gmail غير مفعّل حاليًا.").count(), "Requires configured mock Google ID");
  await dialog.getByTestId("gmail-connect").click();
  await expect(dialog.getByTestId("email-frequency")).toContainText("شهري");
  await expect(dialog.getByTestId("email-payment-proof")).toContainText("2027-03-24");
  await expect(dialog.getByTestId("email-save")).toBeDisabled();
  await dialog.getByRole("checkbox",{name:"أضف ChatGPT"}).check();
  await dialog.getByTestId("email-save").click();
  await expect(dialog).toBeHidden();
  await expect(day("2027-04-24")).toHaveAttribute("data-count","1");
  await calendar.getByTestId("cal-next").click();
  await expect(day("2027-05-24")).toHaveAttribute("data-count","1");
});
