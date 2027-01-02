export type PaymentUnit = "USD" | "SAR";
export type PaymentInput = { amount: string; unit?: PaymentUnit; previousUsd?: string };

// Round a dollar amount once, from cents to halalas. Bank fees are separate.
export function amountInSar(value: string, unit: PaymentInput["unit"]) {
  if (!/^\d{1,7}(?:\.\d{1,2})?$/.test(value)) return null;
  const cents = Math.round(Number(value) * 100);
  if (!cents) return null;
  return (unit === "USD" ? Math.round(cents * 375 / 100) : cents) / 100;
}

export function savedPayment(current?: {amount?: number; originalUsd?: number}): PaymentInput {
  const usd = current?.originalUsd;
  if (usd && amountInSar(String(usd), "USD") === current.amount) {
    return {unit: "USD", amount: String(usd)};
  }
  return {unit: "SAR", amount: current?.amount ? String(current.amount) : ""};
}

// Keep the user's dollar edit through a round trip. A SAR override can be an
// actual card charge, so never reverse-convert it into a fictitious USD receipt.
export function switchUnit<T extends PaymentInput>(draft: T, unit: PaymentUnit, receiptUsd?: number | null): Omit<T, keyof PaymentInput> & PaymentInput {
  if (unit === draft.unit) return draft;
  if (unit === "USD") {
    return { ...draft, unit, amount: draft.previousUsd ?? (receiptUsd ? String(receiptUsd) : "") };
  }
  const sar = amountInSar(draft.amount, draft.unit);
  return { ...draft, unit, previousUsd: draft.amount, amount: sar ? sar.toFixed(2) : "" };
}


// Switching the display to riyals must not erase the invoice amount on save.
export function sourceUsd(payment: PaymentInput): number | undefined {
  const original = payment.unit === "USD" ? payment.amount : payment.previousUsd;
  if (!original) return undefined;
  const converted = amountInSar(original, "USD");
  return converted && converted === amountInSar(payment.amount, payment.unit) ? Number(original) : undefined;
}
