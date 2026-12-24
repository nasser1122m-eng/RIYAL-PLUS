// ريال+: the small square that stands for a commitment: on a day of the calendar, in a row, on its card.
// 24 Dec 2026, the owner: «ابي يكون فيه شعارات الشركات مو بس شعارات شكلية». Where the project holds the company's
// own logo file, that is what shows. Where it does not, our line icon for the kind shows: a logo is never drawn
// here by hand. If a logo's file fails to load, the icon takes its place, so no day shows a broken picture.
import { useState } from "react";
import { iconOf } from "@/app/lib/kind-icons";
import { cn } from "@/app/lib/utils";
import { brandMarkOf } from "@/lib/brand-mark";

/** `quiet` is a day that has passed. The picture is decoration beside a name, so it carries no text of its own. */
export default function Mark({ sub, quiet = false, className }) {
  const brand = brandMarkOf(sub);
  const [broken, setBroken] = useState(false);
  if (brand?.logo && !broken) {
    return (
      <span className={cn("grid shrink-0 place-items-center overflow-hidden rounded-[13px] bg-white shadow-[0_0_0_1px_rgba(56,45,54,0.1)]", quiet && "opacity-60", className)} data-mark="logo" data-brand={brand.id}>
        <img src={brand.logo} alt="" width="40" height="40" decoding="async" onError={() => setBroken(true)} className="h-full w-full object-cover" />
      </span>
    );
  }
  const Icon = iconOf(sub);
  return (
    <span className={cn("grid shrink-0 place-items-center rounded-[13px]", quiet ? "bg-[#F3EDE9] text-ink-soft" : "bg-brand-soft text-brand-deep", className)} data-mark="kind">
      <Icon className="h-[19px] w-[19px]" strokeWidth={2.1} aria-hidden="true" />
    </span>
  );
}

/** Whether a commitment shows a company's logo: on a day shared by several, one that does goes on top. */
export const hasLogo = (sub) => Boolean(brandMarkOf(sub)?.logo);
