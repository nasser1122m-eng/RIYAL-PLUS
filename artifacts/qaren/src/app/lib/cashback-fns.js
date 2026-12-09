import { createServerFn } from "@/app/shim/start";
import { z } from "zod";
import { requireUser } from "@/app/lib/auth-middleware";

const itemsOf = (page) => (Array.isArray(page) ? page : page?.items ?? []);

export const getCashbackOverview = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const base44 = context.getBase44();

    const [partnersPage, claimsPage] = await Promise.all([
      base44.entities.Partner.filter({ is_active: true }, { limit: 100 }),
      base44.entities.CashbackClaim.list({ sort: "-created_date", limit: 100 }),
    ]);

    const partners = itemsOf(partnersPage).map((partner) => ({
      id: partner.id,
      name_ar: partner.name_ar,
      category: partner.category,
      cashback_pct: Number(partner.cashback_pct || 0),
      city: partner.city,
      address_ar: partner.address_ar,
      lat: Number(partner.lat || 0),
      lng: Number(partner.lng || 0),
      perk_ar: partner.perk_ar,
    }));

    const claims = itemsOf(claimsPage).map((claim) => ({
      id: claim.id,
      partner_name: claim.partner_name,
      category: claim.category,
      total: Number(claim.total || 0),
      cashback: Number(claim.cashback || 0),
      destination: claim.destination,
      status: claim.status,
      created_date: claim.created_date,
    }));

    const byDestination = { travel: 0, home: 0, car: 0, invest: 0 };
    let earned = 0;
    for (const claim of claims) {
      earned += claim.cashback;
      if (byDestination[claim.destination] != null) byDestination[claim.destination] += claim.cashback;
    }

    return {
      partners,
      claims: claims.slice(0, 8),
      totals: {
        earned: Math.round(earned * 100) / 100,
        count: claims.length,
        byDestination: Object.fromEntries(
          Object.entries(byDestination).map(([key, value]) => [key, Math.round(value * 100) / 100]),
        ),
      },
    };
  });

export const readBill = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ file_uri: z.string().min(4).max(400) }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();

    const result = await base44.asServiceRole.integrations.Core.InvokeLLM({
      prompt: `This image is a purchase receipt from a store in Saudi Arabia.
Read the final amount the customer paid, in Saudi Riyals (SAR), including VAT.
Ignore subtotal, VAT lines, discounts and change; use the grand total actually paid.
Also read the merchant name as printed on the receipt.
If the amount is unreadable, return total 0.`,
      file_urls: [data.file_uri],
      response_json_schema: {
        type: "object",
        properties: {
          merchant: { type: "string" },
          total: { type: "number" },
        },
        required: ["merchant", "total"],
      },
    });

    return {
      merchant: String(result?.merchant || "").slice(0, 80),
      total: Math.max(0, Math.round(Number(result?.total || 0) * 100) / 100),
    };
  });

export const submitCashback = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      partner_id: z.string().min(1).max(60),
      total: z.number().min(1).max(100000),
      destination: z.enum(["travel", "home", "car", "invest"]),
      bill_file_uri: z.string().max(400).optional(),
      merchant: z.string().max(80).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const partner = await base44.entities.Partner.get(data.partner_id);

    const rate = Math.min(20, Math.max(5, Number(partner.cashback_pct || 5)));
    const cashback = Math.round(data.total * rate) / 100;

    const claim = await base44.entities.CashbackClaim.create({
      partner_id: partner.id,
      partner_name: partner.name_ar,
      category: partner.category,
      merchant: data.merchant || partner.name_ar,
      total: Math.round(data.total * 100) / 100,
      rate,
      cashback,
      destination: data.destination,
      bill_file_uri: data.bill_file_uri,
      status: "approved",
    });

    return { id: claim.id, cashback, rate };
  });