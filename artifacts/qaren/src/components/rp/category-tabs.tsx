import type { LucideIcon } from "lucide-react";
import { Link } from "wouter";

/** One horizontal row of category pills; the active pill is solid green. */
export function CategoryTabs({
  items,
  active,
}: {
  items: { label: string; href: string; icon: LucideIcon }[];
  active?: string;
}) {
  return (
    <nav className="rp-category-tabs border-b border-[var(--rp-line)] bg-white" aria-label="التصنيفات">
      <div className="rp-container flex gap-2 overflow-x-auto py-3 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {items.map(({ label, href, icon: Icon }) => {
          const isActive = active === href;
          return (
            <Link
              href={href}
              key={href}
              aria-current={isActive ? "page" : undefined}
              className={`rp-chip h-11 shrink-0 gap-2 whitespace-nowrap px-4 text-[15px] no-underline ${isActive ? "rp-chip-active" : ""}`}
            >
              <Icon className="h-4 w-4" aria-hidden />
              {label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
