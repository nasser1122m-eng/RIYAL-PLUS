import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { createGmailScan, scanGmail, scanGmailQuick } from "./email-providers";
import { parseEmail, type EmailMessage } from "./email-subscriptions";

const bytes = Buffer.from("%PDF-1.5 sample");
const pdf = { mimeType: "application/pdf", filename: "Receipt-123.pdf",
  body: { attachmentId: "safe_123", size: bytes.length } };
const receipt = "Claude Pro monthly subscription. Dec 29, 2026 – Jan 29, 2027. Amount paid USD 20.";
const auth = "mx.google.com; dmarc=pass (p=reject) header.from=anthropic.com";
const sender = "Anthropic <billing@anthropic.com>";
type Mail = {
  source?: string; signature?: string; subject?: string; text?: string;
  file?: { mimeType: string; filename: string; body: { attachmentId?: string; data?: string; size?: number } };
};

function fixture(t: TestContext, mails: Mail[]) {
  const contacts: URL[] = [];
  const delivered: EmailMessage[] = [];
  const scan = createGmailScan();
  const attachments: RequestInit[] = [];
  t.mock.method(globalThis, "fetch", async (href: string, options: RequestInit) => {
    const url = new URL(href);
    contacts.push(url);
    if (url.pathname.endsWith("/profile")) return Response.json({emailAddress:"synthetic@example.invalid"});
    if (url.pathname.endsWith("/threads")) return Response.json({threads:[]});
    if (url.pathname.endsWith("/messages")) return Response.json({messages:mails.map((_, i)=>({id:String(i)}))});
    if (url.pathname.endsWith("/attachments/safe_123")) {
      attachments.push(options);
      return Response.json({data:bytes.toString("base64url"),size:bytes.length});
    }
    const id = url.pathname.split("/").pop()!;
    const mail = mails[Number(id)]!;
    return Response.json({ id, internalDate: String(Date.now()), payload: {
      headers: [
        {name:"Subject",value:mail.subject ?? "Your receipt from Anthropic"},
        {name:"From",value:mail.source ?? sender}, {name:"Authentication-Results",value:mail.signature ?? auth},
      ],
      mimeType:"multipart/mixed", parts:[
        {mimeType:"text/plain",body:{data:Buffer.from(mail.text ?? "See attached receipt.").toString("base64url")}},
        mail.file ?? pdf,
      ],
    }});
  });
  const options = {scan,onMessage:(mail:EmailMessage)=>{delivered.push(mail)}};
  return {contacts,attachments,delivered,options};
}

test("PDFs stay closed until the user opts in, even on direct receipts", async t => {
  const f = fixture(t,[{}]);
  await scanGmailQuick("fake",new AbortController().signal,f.options);
  assert.equal(f.attachments.length,0);
  assert.equal(f.delivered[0]?.text,"See attached receipt.");
});

test("a scoped local PDF callback enriches a matching receipt under the quick scan budget", async t => {
  const f = fixture(t,[{}]);
  let input = "";
  await scanGmailQuick("fake",new AbortController().signal,{...f.options, readReceiptPdf:async(data,signal)=>{
    input = new TextDecoder().decode(data);
    signal.throwIfAborted();
    return receipt;
  }});
  assert.equal(input,bytes.toString());
  assert.equal(f.attachments.length,1);
  assert.equal(f.attachments[0]?.redirect,"error");
  assert.equal(f.attachments[0]?.cache,"no-store");
  assert.equal(f.attachments[0]?.credentials,"omit");
  assert.equal(f.delivered[0]?.receiptText,receipt);
  assert.equal(f.delivered[0]?.text,"See attached receipt.");
  const evidence = parseEmail(f.delivered[0]!, "2027-01-02").row;
  assert.equal(evidence?.name,"Claude");
  assert.deepEqual(evidence?.period,{start:"2026-12-29",end:"2027-01-29"});
  assert.deepEqual(evidence?.price,{amount:20,currency:"USD"});
  assert.equal(f.options.scan.checked,1);
  assert.ok(!JSON.stringify(f.options.scan).includes("Claude"));
  assert.ok(f.contacts.every(url=>url.origin==="https://gmail.googleapis.com"));
  assert.ok(f.contacts.reduce((total,url)=>total+(/\/(messages|profile)$/.test(url.pathname)?5:url.pathname.endsWith("/threads")?10:60),0)<=5400);
});

test("only signed provider receipts with missing details and safe PDF metadata are eligible", async t => {
  const f = fixture(t,[
    {source:"Anthropic <billing@anthropic.com.bad.example>"},
    {signature:"mx.google.com; dmarc=fail header.from=anthropic.com"},
    {signature:"mx.google.com; dkim=pass header.i=@thirdparty.example"},
    {signature:""},
    {subject:"Your Anthropic API credits receipt"},
    {subject:"Claude news"},
    {text:"Claude Pro subscription. USD 20. Next billing date May 20, 2027."},
    {file:{...pdf,filename:"private.pdf"}},
    {file:{...pdf,body:{...pdf.body,size:1048577}}},
    {file:{...pdf,body:{...pdf.body,attachmentId:"../another"}}},
    {file:{...pdf,body:{data:"bm90LWEtcGRm",size:9}}},
    {source:"receipts@stripe.com",signature:"mx.google.com; dmarc=pass header.from=stripe.com",subject:"Your receipt"},
  ]);
  let calls = 0;
  await scanGmailQuick("fake",new AbortController().signal,{...f.options,readReceiptPdf:async()=>{calls++;return receipt}});
  assert.equal(f.options.scan.checked,12);
  assert.equal(calls,0);
  assert.equal(f.attachments.length,0);
});

test("full scan accepts inline Stripe receipt, ignores a different product or a locked file", async t => {
  const f = fixture(t,[
    {source:"receipts@stripe.com",signature:"mx.google.com; dkim=pass header.i=@stripe.com",
      subject:"Your receipt from OpenAI", file:{...pdf,body:{data:bytes.toString("base64url"),size:bytes.length}}},
    {}, {},
  ]);
  let count = 0;
  await scanGmail("fake",new AbortController().signal,{...f.options,readReceiptPdf:async()=>{
    if (++count === 3) throw Error("locked");
    return "ChatGPT Plus subscription. Total paid SAR 80.";
  }});
  assert.equal(count,3);
  assert.equal(f.attachments.length,2);
  assert.match(f.delivered.find(row=>row.id==="0")!.receiptText!,/ChatGPT Plus/);
  assert.ok(f.delivered.filter(row=>row.id!=="0").every(row=>row.text==="See attached receipt."));
});

test("cancelling the scan aborts PDF extraction and prevents delivery", async t => {
  const f = fixture(t,[{}]);
  const controller = new AbortController();
  let child: AbortSignal | undefined;
  const operation = scanGmailQuick("fake",controller.signal,{...f.options,readReceiptPdf:async(_,signal)=>{
    child = signal;
    controller.abort();
    return receipt;
  }});
  await assert.rejects(operation,{name:"AbortError"});
  assert.ok(child?.aborted);
  assert.equal(f.delivered.length,0);
  assert.equal(f.options.scan.seen.size,0);
});

test("only four receipt PDFs enter the parser per account", async t => {
  const f = fixture(t,Array.from({length:8},()=>({})));
  await scanGmailQuick("fake",new AbortController().signal,{...f.options,readReceiptPdf:async()=>receipt});
  assert.equal(f.attachments.length,4);
  assert.equal(f.delivered.length,8);
});

test("an unresponsive PDF reader times out without losing the original body", async t => {
  t.mock.timers.enable({apis:["setTimeout"]});
  const f = fixture(t,[{}]);
  let started!: () => void;
  let child: AbortSignal | undefined;
  const reading = new Promise<void>(resolve=>{started = resolve});
  const operation = scanGmailQuick("fake",new AbortController().signal,{...f.options,readReceiptPdf:async(_,signal)=>{
    child = signal;
    started();
    return new Promise<string>(()=>{});
  }});
  await reading;
  t.mock.timers.tick(3500);
  await operation;
  assert.equal(child?.aborted,true);
  assert.equal(f.delivered[0]?.text,"See attached receipt.");
});
