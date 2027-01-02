import test from "node:test";
import assert from "node:assert/strict";
import { aiBilling } from "./email-ai-billing";

const gpt = "OpenAI <noreply@tm.openai.com>";
const claude = "Anthropic <billing@mail.anthropic.com>";
const stripe = "receipts+acct_123@stripe.com";

test("named consumer receipts work directly, through Stripe and through stores", () => {
  for (const [from, subject, body, id] of [
    [gpt, "your receipt from openai opco, llc #1000-0001", "chatgpt plus subscription $20.00", "chatgpt"],
    [stripe, "your receipt from anthropic, pbc #2040-1234", "claude max $100", "claude"],
    ["OpenAI <notify@billing.stripe.email>", "receipt #1234", "chat gpt go. amount paid sar 35", "chatgpt"],
    [claude, "invoice #2637", "claude pro. payment successful.", "claude"],
    ["Apple <no_reply@email.apple.com>", "your receipt from apple", "chatgpt plus. monthly subscription. total $19.99", "chatgpt"],
    ["googleplay-noreply@google.com", "تاكيد طلب google play", "اشتراك كلود برو 79 ريال", "claude"],
    [gpt, "ايصال من openai", "تم خصم مبلغ 79 ريال لاشتراك شات جي بي تي بلس", "chatgpt"],
  ] as const) assert.deepEqual(aiBilling(from, subject, body), { id, proof: "receipt" }, subject);
});

test("consumer activation and completed renewals without a settled charge", () => {
  for (const [from, subject, body, id] of [
    ["", "your chatgpt plus monthly subscription renewed", "", "chatgpt"],
    [gpt, "thank you for subscribing to chatgpt plus", "your next payment will be $20", "chatgpt"],
    [claude, "your claude pro subscription is active", "", "claude"],
    ["noreply@claude.ai", "تم تجديد اشتراكك في كلود", "79 ريال", "claude"],
  ] as const) assert.deepEqual(aiBilling(from, subject, body), { id, proof: "subscription" }, subject);
});

test("status changes supersede old receipts and offers to return", () => {
  for (const [from, subject, body, id] of [
    [gpt, "your chatgpt plus subscription has been cancelled", "resubscribe now", "chatgpt"],
    [gpt, "your subscription has been canceled", "", "chatgpt"],
    [stripe, "claude pro payment failed", "receipt #1234", "claude"],
    [claude, "تم الغاء اشتراكك في كلود برو", "اشترك الان", "claude"],
    [claude, "refund issued", "claude max", "claude"],
  ] as const) assert.deepEqual(aiBilling(from, subject, body), { id, proof: "status" }, subject);
});

test("an unitemized receipt or unpaid invoice stays ambiguous even at a familiar price", () => {
  for (const [from, subject, body, id] of [
    [stripe, "your receipt from openai opco, llc #1234-9876", "amount paid $20.00", "chatgpt"],
    ["Anthropic, PBC <receipts@stripe.com>", "your receipt #4001-2845", "$20", "claude"],
    [gpt, "your chatgpt plus invoice", "amount due $20.00", "chatgpt"],
    [claude, "upcoming invoice for claude pro", "you will be charged $20", "claude"],
  ] as const) assert.deepEqual(aiBilling(from, subject, body), { id, proof: "ambiguous" }, subject);
});

test("API credits, other products, codes and promotions are not consumer subscription evidence", () => {
  assert.equal(aiBilling(stripe, "your receipt for a new laptop", "amount paid $20"), null);
  for (const [from, subject, body] of [
    [stripe, "your receipt from openai #1234", "api usage $20"],
    [gpt, "chatgpt plus api subscription cancelled", "your payment failed"],
    [claude, "your receipt from anthropic", "prepaid credits. amount paid $20.00"],
    [claude, "your receipt", "claude code usage. payment received."],
    [gpt, "your chatgpt verification code", "chatgpt plus"],
    [gpt, "upgrade to chatgpt plus", "monthly subscription $20.00"],
    ["News <news@other.example>", "your receipt", "monthly subscription includes chatgpt plus"],
    ["OpenAI <noreply@openai.com.example>", "your chatgpt plus receipt", "payment received."],
    ["receipts@stripe.com", "your receipt", "compare claude pro and chatgpt plus"],
    [gpt, "تم شحن الرصيد", "ايصال شراء رصيد واجهه برمجه التطبيقات"],
  ] as const) assert.equal(aiBilling(from, subject, body)?.proof, "unrelated", subject);
});

test("scheduled plan dates require caller validation, ordinary reminders do not qualify", () => {
  for (const [from, subject, body, id] of [
    [gpt, "chatgpt plus", "next billing date march 4, 2027", "chatgpt"],
    [claude, "your claude pro subscription", "renews on 2027-01-15", "claude"],
    [gpt, "اشتراك شات جي بي تي بلس", "تاريخ التجديد 2027-02-01", "chatgpt"],
  ] as const) assert.deepEqual(aiBilling(from, subject, body), { id, proof: "scheduled" }, subject);
  assert.equal(aiBilling(gpt, "chatgpt plus renewal reminder", "your plan renews soon")?.proof, "unrelated");
});

test("trials and direct provider failures stay distinct from successful subscriptions", () => {
  assert.equal(aiBilling(claude, "payment failed from anthropic", "")?.proof, "status");
  assert.equal(aiBilling(claude, "payment failed from anthropic", "your api invoice")?.proof, "unrelated");
  assert.equal(aiBilling(gpt, "your chatgpt plus trial has started", "next billing date 2027-01-15")?.proof, "ambiguous");
  assert.equal(aiBilling(claude, "your free trial ends on 2027-01-15", "claude pro")?.proof, "ambiguous");
  assert.equal(aiBilling(stripe, "your receipt from openai", "chatgpt plus amount paid $20.00 amount due $0.00")?.proof, "receipt");
});
