import type { InvoiceClock, Level } from "./rules";

export const SHOP_TYPES = ["dining", "cafes", "groceries", "fuel", "pharmacy", "fashion", "electronics", "beauty", "car_services", "entertainment", "other"] as const;
export type ShopType = (typeof SHOP_TYPES)[number];
export type ShopStatus = "pending" | "active" | "paused" | "rejected";

export interface Shop {
  id: number;
  nameAr: string;
  type: ShopType;
  city: string;
  district: string | null;
  vatNumber: string | null;
  /** The shop's two numbers: where the cashback starts and the highest it reaches. */
  basePercent: number;
  maxPercent: number;
  /** Most cashback on one bill, in SAR. */
  maxCashback: number | null;
  addressAr: string | null;
  mapUrl: string | null;
  status: ShopStatus;
  /** Secret in the owner's dashboard link. */
  shopKey: string | null;
  /** Public code printed in the table QR. */
  tableCode: string | null;
  contactName: string | null;
  phone: string | null;
  invoiceClock: InvoiceClock;
  createdAt: Date;
  demo?: boolean;
}
export type NewShop = Omit<Shop, "id" | "createdAt" | "demo" | "invoiceClock" | "addressAr" | "mapUrl">;

export interface CbEvent {
  id: number;
  customerId: string;
  shopId: number;
  kind: "activate" | "table";
  createdAt: Date;
  expiresAt: Date | null;
}

export type ClaimStatus = "pending" | "confirmed" | "rejected";
export interface Claim {
  id: number;
  customerId: string;
  shopId: number;
  invoiceKey: string;
  sellerName: string;
  vatNumber: string | null;
  invoiceAt: Date;
  amount: number;
  /** Which bill of the customer's at this shop inside the window this was. */
  visit: number;
  level: Level;
  cashbackPercent: number;
  cashbackSar: number;
  firstAtShop: boolean;
  /** Who brought the customer to this shop: Riyal+ or the shop itself. Set on the first bill, carried after. */
  source: "riyal" | "shop";
  activationAt: Date | null;
  commissionPercent: number;
  commissionSar: number;
  status: ClaimStatus;
  demo: boolean;
  createdAt: Date;
  decidedAt: Date | null;
}

export interface RequestRow {
  kind: string;
  shopName: string;
  type: string | null;
  city: string | null;
  district: string | null;
  contactName: string | null;
  phone: string | null;
  createdAt: Date;
}

/** Storage the engine runs on: Postgres in production, memory in tests and the preview. */
export interface Store {
  activeShops(): Promise<Shop[]>;
  allShops(): Promise<Shop[]>;
  shopById(id: number): Promise<Shop | null>;
  shopByKey(key: string): Promise<Shop | null>;
  shopByTableCode(code: string): Promise<Shop | null>;
  insertShop(shop: NewShop, now: Date): Promise<Shop>;
  updateShop(id: number, patch: Partial<Pick<Shop, "basePercent" | "maxPercent" | "maxCashback" | "status" | "invoiceClock">>): Promise<void>;
  touchCustomer(id: string, now: Date): Promise<void>;
  addEvent(event: Omit<CbEvent, "id">): Promise<CbEvent>;
  eventsOf(customerId: string, since: Date): Promise<CbEvent[]>;
  claimByInvoiceKey(key: string): Promise<Claim | null>;
  claimById(id: number): Promise<Claim | null>;
  /** Rejects when the invoice key is already taken. */
  insertClaim(claim: Omit<Claim, "id">): Promise<Claim>;
  claimsOfCustomer(customerId: string): Promise<Claim[]>;
  claimsOfShop(shopId: number, limit: number): Promise<Claim[]>;
  setClaimStatus(id: number, status: ClaimStatus, now: Date): Promise<void>;
  /** Pending claims created before `before` become confirmed. */
  confirmDue(before: Date, now: Date): Promise<void>;
  requests(limit: number): Promise<RequestRow[]>;
}
