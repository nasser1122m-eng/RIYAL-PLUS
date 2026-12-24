/**
 * ريال+: the company behind a commitment, and its logo when the project holds one (24 Dec 2026).
 *
 * The owner's word on the calendar: «ابي يكون فيه شعارات الشركات مو بس شعارات شكلية». A commitment picked from
 * our lists is tied to a company; where that company's own logo file is in public/brands, the calendar shows it.
 * Where it is not, nothing is drawn in its place here: the calendar falls back to our line icon for the kind, and
 * the logo is shown the day its file is added and named in the catalogue.
 *
 * A commitment he typed himself, or one of a kind that names no company (the gym, home help), has none.
 */
import { MOBILE_BRANDS, MOBILE_PLANS, NET_BRANDS, NET_PLANS, SERVICES, type NetPlan } from "./subs-catalog";

export interface BrandMark {
  id: string;
  name: string;
  /** A path under public/, or null when the project holds no logo for the company. */
  logo: string | null;
}

/** The name an internet plan carries in the list he picks from, and so the name of a commitment made from it. */
export const netLabelOf = (plan: Pick<NetPlan, "brand" | "name">): string => `إنترنت ${NET_BRANDS[plan.brand]} ${plan.name}`;

const phoneBrand = (id: string): BrandMark | null => {
  const brand = MOBILE_BRANDS.find((one) => one.id === id);
  return brand ? { id: brand.id, name: brand.nameAr, logo: brand.logo } : null;
};

/** An internet company: the same company's logo as its phone side where it has one (stc, Zain); GO has no file. */
const netBrand = (id: NetPlan["brand"]): BrandMark => phoneBrand(id) ?? { id, name: NET_BRANDS[id], logo: null };

interface Tied {
  name?: string | null;
  commit?: { ref?: { type?: string; plan?: string; service?: string } | null } | null;
}

export function brandMarkOf(sub: Tied | null | undefined): BrandMark | null {
  const ref = sub?.commit?.ref;
  if (ref?.type === "mobile") {
    const plan = MOBILE_PLANS.find((one) => one.id === ref.plan);
    return plan ? phoneBrand(plan.brand) : null;
  }
  if (ref?.type === "service") {
    const service = SERVICES.find((one) => one.id === ref.service);
    return service ? { id: service.id, name: service.nameAr, logo: service.logo } : null;
  }
  // An internet plan carries no reference: it is known by the name the list gave it.
  const name = String(sub?.name ?? "").trim();
  const plan = name ? NET_PLANS.find((one) => netLabelOf(one) === name) : undefined;
  return plan ? netBrand(plan.brand) : null;
}

/** Every logo path the catalogue names, once each. */
export const catalogueLogos = (): string[] => [...new Set([...MOBILE_BRANDS.map((one) => one.logo), ...SERVICES.map((one) => one.logo)].filter((path): path is string => Boolean(path)))];
