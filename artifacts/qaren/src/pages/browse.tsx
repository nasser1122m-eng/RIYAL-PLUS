import { useMemo } from "react";
import { Link } from "wouter";
import { BookOpen, ChevronLeft, CreditCard as CreditCardIcon, Landmark, Scale, Store, Tag } from "lucide-react";
import { useListCards } from "@workspace/api-client-react";

import { KPageHeader } from "@/components/kit";
import { usePublicOffers } from "@/components/rp/offer-tile";
import { SearchSuggest } from "@/components/rp/search-suggest";
import { useStores } from "@/components/rp/wallet-hub";
import { ARTICLES } from "@/lib/articles";
import { NAMES } from "@/lib/names";
import { num } from "@/lib/my-wallet";
import { usePageMeta } from "@/lib/page-meta";

import "@/components/rp/wallet-parts.css";

/**
 * «تصفّح», the library (Nasser's builder prompt, 20 Nov 2026): the third tab. A search box, then five shelves with
 * their counts from the database, and «قارن البطاقات» under them. The pages behind the shelves are unchanged. What the
 * home page, the phone menu and twelve footer links used to offer is here, in one place.
 */
export default function BrowsePage() {
  usePageMeta({ title: "تصفّح: البطاقات والعروض والمتاجر | ريال+", description: "مكتبة ريال+: كل البطاقات الائتمانية، عروض البنوك، المتاجر، البنوك والأدلة، وبحث فيها كلها." });
  const { data: all } = useListCards({ limit: 250 });
  const cards = useMemo(() => (all ?? []).filter((c) => !c.slug.endsWith("-business")), [all]);
  const banks = useMemo(() => new Set(cards.map((c) => c.bank.slug)).size, [cards]);
  const offers = usePublicOffers();
  const stores = useStores();
  const shelves: { href: string; label: string; unit: string; count: number | null; Icon: typeof Tag; testId: string }[] = [
    { href: "/cards", label: NAMES.cards, unit: "بطاقة", count: all ? cards.length : null, Icon: CreditCardIcon, testId: "cards" },
    { href: "/offers?scope=all", label: NAMES.offers, unit: "عرض", count: offers && !offers.failed ? offers.offers.length : null, Icon: Tag, testId: "offers" },
    { href: "/shops", label: NAMES.stores, unit: "متجر", count: stores ? stores.length : null, Icon: Store, testId: "stores" },
    { href: "/banks", label: NAMES.banks, unit: "بنك", count: all ? banks : null, Icon: Landmark, testId: "banks" },
    { href: "/learn", label: NAMES.learn, unit: "دليل", count: ARTICLES.length, Icon: BookOpen, testId: "learn" },
  ];
  return (
    <div className="k k-page br" data-testid="browse">
      <KPageHeader title="تصفّح" line="كل اللي في ريال+، في مكان واحد." />
      <div className="br-search" data-testid="browse-search">
        <SearchSuggest variant="page" />
      </div>
      <ul className="br-shelves">
        {shelves.map(({ href, label, unit, count, Icon, testId }) => (
          <li key={href}>
            <Link href={href} className="br-shelf" data-testid={`link-browse-${testId}`}>
              <span className="br-shelf-icon">
                <Icon aria-hidden />
              </span>
              <b>{label}</b>
              <span className="br-shelf-count">{count == null ? "…" : `${num(count)} ${unit}`}</span>
              <ChevronLeft aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
      <Link href="/cards/compare" className="br-compare" data-testid="link-browse-compare">
        <Scale aria-hidden /> {NAMES.compare}
      </Link>
    </div>
  );
}
