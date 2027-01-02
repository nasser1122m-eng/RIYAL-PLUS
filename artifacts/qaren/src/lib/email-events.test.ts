import test from "node:test";
import assert from "node:assert/strict";
import { billingEvents } from "./email-events";

test("confirmed terminations and disabled renewals supersede payment language", () => {
  for (const text of [
    "your netflix membership has been cancelled", "we canceled your youtube premium subscription",
    "your monthly subscription will end on june 5", "your subscription to cloud pro has been canceled", "your plan expires on 2027-01-01",
    "your subscription to premium on google play was canceled", "your plan won't auto-renew",
    "your subscription from example will be cancelled", "سيتم الغاء اشتراكك", "your membership won't automatically renew", "auto-renewal is turned off", "you turned off automatic renewal",
    "your trial has ended", "تم الغاء اشتراكك", "تم ايقاف التجديد التلقائي", "لن يتم تجديد اشتراكك",
    "انتهت تجربتك المجانيه", "انتهى اشتراكك", "ستنتهي عضويتك", "اشتراكك ملغى", "التجديد التلقائي غير مفعل",
  ]) assert.deepEqual(billingEvents(text + ". total paid sar 49"), {
    cancelled: true, failed: false, paid: false, renewed: false, reactivated: false,
  }, text);
});

test("conditional, unrelated cancellations and support footers do not end a paid subscription", () => {
  for (const footer of [
    "cancellation confirmed for your flight", "cancel at any time", "your order was cancelled", "if your plan is canceled, you will lose access",
    "your subscription expires on june 5 unless you renew", "your trial ends on monday", "your card will expire soon",
    "if you turned off auto-renewal, check your settings", "اذا تم الغاء اشتراكك", "يمكنك الغاء الاشتراك في اي وقت",
  ]) {
    const event = billingEvents("payment successful. " + footer);
    assert.equal(event.cancelled, false, footer);
    assert.equal(event.paid, true, footer);
  }
});

test("past due, failed and refunded charges never count as paid or renewed", () => {
  for (const text of ["payment has been declined", "your payment failed", "unable to renew your subscription",
    "we have refunded the payment", "refund issued", "فشل الدفع", "لم يتم تجديد اشتراكك", "تعذر تجديد الاشتراك", "لم يتم خصم المبلغ", "تم استرداد المبلغ"]) {
    const event = billingEvents("subscription renewed. paid sar 19. " + text);
    assert.ok(event.failed && !event.paid && !event.renewed, text);
  }
});

test("only completed events are positive evidence", () => {
  for (const text of [
    "your subscription will be renewed tomorrow", "you will be charged sar 49", "your next payment is sar 49",
    "subscription renewal reminder", "resubscribe today", "your subscription has not been renewed", "اذا تم تجديد اشتراكك",
    "لم يتم تجديد اشتراكك", "سيتم خصم 49 ريال", "سيتم تجديد اشتراكك", "اعد تفعيل اشتراكك",
  ]) {
    const event = billingEvents(text);
    assert.ok(!event.renewed && !event.reactivated && !event.paid, text);
  }
  assert.ok(billingEvents("your subscription has been successfully renewed").renewed);
  assert.ok(billingEvents("your subscription from example on google play has renewed").renewed);
  assert.ok(billingEvents("تم تجديد اشتراكك في شاهد").renewed);
  assert.ok(billingEvents("تم خصم مبلغ 35 ريال").paid);
  assert.ok(billingEvents("you've been charged $14.50").paid);
  assert.ok(billingEvents("your subscription has been reactivated").reactivated);
  assert.ok(billingEvents("تم اعاده تفعيل اشتراكك").reactivated);
});
