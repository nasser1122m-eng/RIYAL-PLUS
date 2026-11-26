import { PointsPill } from "./points";
import { ACCOUNTS_OPEN, CARDS_ONLY, OFFERS_ENABLED, POINTS_ENABLED, isClosed, openLinks } from "@/lib/features";
import { SoonRibbon } from "./soon";
import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "wouter";
import * as Navigation from "@radix-ui/react-navigation-menu";
import { useAuth, useClerk } from "@/lib/auth";
import { ChevronDown, Heart, Menu, Search, User, X } from "lucide-react";
import { AGENT_DOORS, agentDoor } from "@/lib/agent-doors";
import { siteTabs, tabOf } from "@/lib/site-tabs";
import { isBarGuest } from "@/lib/guest";
import { useGetMarketSnapshot, useListCards } from "@workspace/api-client-react";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ARTICLES } from "@/lib/articles";
import { CARD_CATEGORY_LABELS, OFFER_CATEGORY_LABELS, INVESTMENT_TYPE_LABELS, INSURANCE_TYPE_LABELS, LOAN_TYPE_LABELS } from "@/lib/labels";
import { formatPercent, formatSAR } from "@/lib/format";
import { useMySpending } from "@/hooks/use-my-spending";
import { useCardValues, useTypicalCardValues } from "@/hooks/use-card-values";
import { BrandMark, CardRender } from "./primitives";
import { openProfileSheet } from "./profile-sheet";
import { SearchSuggest } from "./search-suggest";
import { walletDoorAr } from "@/lib/my-wallet";
import { NAMES } from "@/lib/names";

type MenuLink = [string, string];
export const calculatorLinks: MenuLink[] = [["الكاش باك", "/calculators#cashback"], ["النقاط", "/calculators#points"], ["الأميال", "/calculators#miles"], ["العائد الاستثماري", "/calculators#investment-return"], ["الفائدة المركبة", "/calculators#compound-interest"]];
const categoryLinks = (labels: Record<string, string>, hub: string, param: string): MenuLink[] => Object.entries(labels).map(([key, label]) => [label, `${hub}?${param}=${key}`]);
const guides = (category?: string): MenuLink[] => ARTICLES.filter(a => !category || a.category === category).map(a => [a.title, `/learn/${a.slug}`]);
const toolLinks: MenuLink[] = [["وين أدفع اليوم؟", "/where-to-pay"], ["أفضل بطاقة لصرفك", "/best-card"], ["هل بطاقتك تخسّرك؟", "/current-card"], ["صمّم محفظتك", "/rayyan"], ["قارن البطاقات", "/compare"], ["كل الحاسبات", "/calculators"]];
type Menu = { id: string; label: string; href: string; links: MenuLink[]; tools: MenuLink[]; guides: MenuLink[]; /** Column headings, when they differ from the usual three. */ titles?: [string, string, string]; /** A plain link in the header: no panel under it. */ plain?: boolean };
/**
 * Every menu the site knows. A menu whose section is switched off (lib/features.ts) is not shown at all, and links
 * into a switched-off section drop out of the menus that stay. Today that leaves the three card menus.
 */
const allMenus: Menu[] = [
  // 17 Nov 2026 (owner's brief: the wallet is the product, offers bring people back): three doors, the wallet, the
  // offers, the cards. «تسوّق» and «المكافآت» come back when points are live; their pages stay. «قارن» and
  // «اسأل ريال+» sit under the cards menu, «تواصل معنا» is in the footer.
  { id: "my-wallet", label: "صمّم محفظتي", href: "/my-wallet", links: [], tools: [], guides: [], plain: true },
  { id: "bank-offers", label: "العروض", href: "/offers", links: [], tools: [], guides: [], plain: true },
  // 20 Nov 2026 (Nasser, 17:30: «rearrange the site according to how we imagine it»): his spending and his subscriptions
  // sit beside the wallet and the offers; the subscription itself closes the row. See lib/agent-doors.ts.
  { id: "spend", label: AGENT_DOORS.spend.label, href: AGENT_DOORS.spend.href, links: [], tools: [], guides: [], plain: true },
  { id: "bills", label: AGENT_DOORS.bills.label, href: AGENT_DOORS.bills.href, links: [], tools: [], guides: [], plain: true },
  { id: "cards", label: "البطاقات", href: "/cards", links: categoryLinks(CARD_CATEGORY_LABELS, "/cards", "category").map(([label, href]) => [`أفضل بطاقات ${label}`, href]), tools: [["محفظتي: كم ترجع بطاقاتك؟", "/my-wallet"], ["اسأل ريال+", "/rayyan"], [NAMES.compare, "/cards/compare"], [NAMES.banks, "/banks"]], guides: guides("البطاقات").slice(0, 4), titles: ["الأفضل في…", "ابدأ من هنا", "أدلة"] },
  { id: "plan", label: AGENT_DOORS.plan.label, href: AGENT_DOORS.plan.href, links: [], tools: [], guides: [], plain: true },
  // 20 Nov 2026 (Nasser: «I can't see them on the site»): the money agent's demo, a sample customer on real card figures.
  { id: "tools", label: "الأدوات", href: "/calculators", links: [[NAMES.ask, "/rayyan"], ["أفضل بطاقة لصرفك", "/best-card"], ["هل بطاقتك تخسّرك؟", "/current-card"], ["وين أدفع اليوم؟", "/where-to-pay"], ["قارن البطاقات", "/compare"]], tools: calculatorLinks, guides: [["أفضل بطاقة لرحلتك", "/travel"], ["حاسبة الأميال", "/calculators#miles"]], titles: ["اختر بطاقتك", "حاسبات", "للسفر"] },
  ...(!OFFERS_ENABLED ? [] : [{ id: "offers", label: "العروض", href: "/offers", links: categoryLinks(OFFER_CATEGORY_LABELS, "/offers", "category"), tools: [["وين أدفع اليوم؟", "/where-to-pay"], ["عروض بطاقاتي", "/account/offers"], ["دليل الشركات", "/companies"], ["ابحث في العروض", "/search"]], guides: guides("العروض") } as Menu]),
  { id: "investments", label: "الاستثمار", href: "/investments", links: categoryLinks(INVESTMENT_TYPE_LABELS, "/investments", "type"), tools: [["قارن المنصات", "/investments/compare"], ["حاسبة العائد", "/calculators#investment-return"]], guides: guides("الاستثمار") },
  { id: "insurance", label: "التأمين", href: "/insurance", links: categoryLinks(INSURANCE_TYPE_LABELS, "/insurance", "type"), tools: [["قدّر تكلفة تأمين سيارتك", "/insurance?type=motor_comprehensive"], ["قارن خطط التأمين", "/insurance/compare"]], guides: guides("التأمين") },
  { id: "loans", label: "التمويل", href: "/loans", links: categoryLinks(LOAN_TYPE_LABELS, "/loans", "type"), tools: [["احسب قسط التمويل", "/loans?type=personal"], ["قارن منتجات التمويل", "/loans/compare"]], guides: guides("التمويل") },
  { id: "business", label: "ريال+ الأعمال", href: "/business", links: [["تمويل سيارات", "/business?type=auto"], ["تمويل عقاري", "/business?type=home"]], tools: [], guides: [] },
  ...(CARDS_ONLY ? [] : [{ id: "learn", label: NAMES.learn, href: "/learn", links: guides("البطاقات"), tools: [[NAMES.method, "/how-we-compare"], ["كيف نكسب؟", "/how-we-compare#revenue"], ["عن ريال+", "/about"]], guides: [], titles: [NAMES.learn, "عن الأرقام", ""], plain: true } as Menu]),
];
export const publicMenus: Menu[] = allMenus
  .filter((menu) => !isClosed(menu.href))
  .map((menu) => ({ ...menu, links: openLinks(menu.links), tools: openLinks(menu.tools), guides: openLinks(menu.guides) }));
const accountLinks: MenuLink[] = ([["حسابي", "/account"], ["نقاطي", "/account/points"], ["بطاقاتي", "/account/cards"], ["وين أدفع اليوم؟", "/where-to-pay"], ["عروض بطاقاتي", "/account/offers"], ["المفضلة", "/favorites"], ["التنبيهات", "/account/alerts"], ["الإعدادات", "/account/settings"]] as MenuLink[]).filter(([, href]) => !isClosed(href));

function FeaturedPick({ id, close }: { id: string; close: () => void }) {
  if (id === "business") return null;
  const isCard = ["cards", "tools", "learn", "travel"].includes(id);
  // The pick follows the visitor's saved spending profile once it exists; until then the engine's value for the stated typical profile.
  const mine = useMySpending();
  const personal = useCardValues();
  const typical = useTypicalCardValues();
  const values = mine.isSet ? personal : typical;
  const cards = useListCards(undefined, { query: { queryKey: ["/api/cards"], enabled: isCard, staleTime: 30 * 60 * 1000 } });
  const market = useGetMarketSnapshot({ query: { queryKey: ["/api/market/snapshot"], enabled: !isCard, staleTime: 30 * 60 * 1000 } });
  if (isCard ? values.isLoading || cards.isLoading : market.isLoading) return <div className="rp-mega-pick rp-mega-skeleton" aria-label="جارٍ تحميل الاختيار" />;
  if (isCard) {
    if (values.isError || cards.isError) return null;
    const ranked = values.results.filter(v => v.status === "valued" && v.netValue !== null && v.rank !== null).sort((a, b) => a.rank! - b.rank!);
    const best = ranked.find(v => cards.data?.some(c => c.id === v.cardId && (id !== "travel" || c.categories.includes("travel"))));
    const card = cards.data?.find(c => c.id === best?.cardId);
    if (!card || !best) return null;
    return <aside className="rp-mega-pick">
      <p className="rp-mega-criterion">{mine.isSet ? "اللي ترجع لك أكثر على صرفك" : "اللي ترجع أكثر على صرف نموذجي"}{id === "travel" ? " بين بطاقات السفر" : ""}</p>
      <CardRender color={card.cardArtColor} bankName={card.bank.nameAr} bank={card.bank} cardName={card.nameAr} imageUrl={card.imageUrl} network={card.network} tier={card.tier} size="sm" />
      <h3>{card.nameAr}</h3><p>{card.bank.nameAr}</p>
      <strong>{formatSAR(best.netValue)} صافي بالسنة</strong>
      <p>{mine.isSet ? `لصرفك ${formatSAR(mine.monthlyTotal)} بالشهر` : typical.labelAr}</p>
      <Link href={`/cards/${card.slug}`}>التفاصيل ←</Link>
      <button type="button" className="rp-mega-value" data-testid={`button-mega-value-${id}`} onClick={() => {
        // Close the panel and hand focus to its trigger first, so the sheet returns focus somewhere that still exists.
        const trigger = document.querySelector<HTMLElement>(`[data-testid="button-mega-${id}"]`);
        close(); trigger?.focus(); openProfileSheet();
      }}>{mine.isSet ? "عدّل صرفك" : "احسبها لصرفك"}</button>
    </aside>;
  }
  if (market.isError) return null;
  const tile = market.data?.groups.find(g => g.key === (id === "investments" ? "investments" : "offers"))?.tiles.find(t => t.key === (id === "investments" ? "minimum_investment" : "discount_percent"));
  if (!tile) return null;
  return <aside className="rp-mega-pick"><p className="rp-mega-criterion">{tile.labelAr}</p>
    <BrandMark name={tile.best.item.nameAr} color="var(--rp-green-700)" src={tile.best.item.imageUrl} size={64} />
    <h3>{tile.best.item.nameAr}</h3><p>{tile.best.item.subtitleAr}</p>
    <strong>{id === "investments" ? `أقل حد أدنى معلن: ${formatSAR(tile.best.value)}` : `خصم ${formatPercent(tile.best.value)}`}</strong>
    <Link href={tile.best.item.href}>التفاصيل ←</Link>
  </aside>;
}

function MenuLists({ item, close }: { item: typeof publicMenus[number]; close?: () => void }) {
  if (item.id === "business") return <>
    <section className="rp-mega-list"><h3>التمويل</h3><ul>{item.links.map(([label, href]) => <li key={href}><Link href={href} onClick={close}>{label}</Link></li>)}</ul></section>
    <section className="rp-mega-list"><h3>التأمين</h3><ul><li><span className="rp-mega-soon" aria-disabled="true">التأمين<SoonRibbon /></span></li></ul></section>
  </>;
  const titles = item.titles ?? ["الأفضل في…", "أدوات وحاسبات", "أدلة"];
  return <>{([[titles[0], item.links], [titles[1], item.tools], [titles[2], item.guides]] as [string, MenuLink[]][]).filter(([, links]) => links.length > 0).map(([title, links]) => <section className="rp-mega-list" key={title as string}>
    <h3>{title as string}</h3><ul>{(links as MenuLink[]).map(([label, href]) => <li key={href}><Link href={href} onClick={close}>{label}</Link></li>)}</ul>
  </section>)}</>;
}

function MobileMenuSection({ item, close }: { item: typeof publicMenus[number]; close: () => void }) {
  const [expanded, setExpanded] = useState(false);
  return <details className="rp-shell-accordion" onToggle={event => setExpanded(event.currentTarget.open)}>
    <summary data-testid={`button-mobile-${item.id}`}>{item.label}<ChevronDown size={18} aria-hidden /></summary>
    {expanded && <><Link href={item.href} onClick={close}>كل {item.label} ←</Link><MenuLists item={item} close={close} /></>}
  </details>;
}

export function PublicHeader() {
  const [loc, setLoc] = useLocation();
  // «المتاجر» sits under the «العروض» door (17 Nov 2026).
  const here = (href: string) => (agentDoor(href) ? agentDoor(loc) === agentDoor(href) : agentDoor(loc) ? false : loc.startsWith(href) || (href === "/offers" && loc.startsWith("/shops")));
  const [menu, setMenu] = useState("");
  const [sheet, setSheet] = useState(false);
  const [search, setSearch] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  const searchButton = useRef<HTMLButtonElement>(null);
  const closeSearch = () => { setSearch(false); searchButton.current?.focus(); };
  const { isSignedIn, isLoaded: authLoaded } = useAuth();
  const guest = isBarGuest(authLoaded, isSignedIn);
  const { signOut } = useClerk();
  const redirect = `?redirect_url=${encodeURIComponent(typeof window === "undefined" ? loc : window.location.pathname + window.location.search)}`;
  useEffect(() => { setMenu(""); setSheet(false); setSearch(false); }, [loc]);
  const actions = <>{isSignedIn ? <><PointsPill /><DropdownMenu dir="rtl"><DropdownMenuTrigger asChild><button className="rp-shell-icon" data-testid="button-account-menu" aria-label="حسابي"><User size={21} /></button></DropdownMenuTrigger>
    <DropdownMenuContent className="rp-public-portal rp-shell-account">{accountLinks.map(([label, href]) => <DropdownMenuItem asChild key={href}><Link href={href}>{label}</Link></DropdownMenuItem>)}<DropdownMenuItem asChild><button data-testid="button-sign-out" onClick={() => signOut({ redirectUrl: "/" })}>تسجيل الخروج</button></DropdownMenuItem></DropdownMenuContent></DropdownMenu></> :
    <>{guest && CARDS_ONLY ? null : <Link className="rp-shell-signin" data-testid="button-sign-in" href={`/sign-in${redirect}`}>تسجيل الدخول</Link>}<Link className="rp-shell-signup" data-testid="link-sign-up" href={`/sign-up${redirect}`}>أنشئ حسابك</Link></>}</>;
  return <header className="rp-shell-header">
    <div className="rp-shell-header-inner">
      <Link href="/" className="rp-shell-logo" aria-label="ريال+">ريال<span>+</span></Link>
      <Navigation.Root dir="rtl" delayDuration={180} skipDelayDuration={300} value={menu} onValueChange={setMenu} className={CARDS_ONLY ? "rp-mega-nav rp-mega-nav--tabs" : "rp-mega-nav"} aria-label="التنقل الرئيسي">
        {/* 20 Nov 2026 (Nasser's builder prompt): on a wide screen the top bar is the same three tabs as the phone's
            bottom bar, in the same order. The long menus return with the other sections. */}
        {CARDS_ONLY ? <Navigation.List className="rp-mega-triggers">{siteTabs(loc, !guest).map(({ tab, label, href }) => <Navigation.Item key={tab}>
          <Navigation.Link asChild active={tabOf(loc) === tab}><Link className="rp-mega-trigger rp-mega-plain" href={href} data-testid={`link-nav-${tab}`} aria-current={tabOf(loc) === tab ? "page" : undefined}>{label}</Link></Navigation.Link>
        </Navigation.Item>)}</Navigation.List> : <Navigation.List className="rp-mega-triggers">{publicMenus.map(item => item.plain ? <Navigation.Item key={item.id}>
          <Navigation.Link asChild active={here(item.href)}><Link className="rp-mega-trigger rp-mega-plain" href={item.href} data-testid={`link-nav-${item.id}`} aria-current={here(item.href) ? "page" : undefined}>{item.id === "my-wallet" ? walletDoorAr() : item.label}</Link></Navigation.Link>
        </Navigation.Item> : <Navigation.Item value={item.id} key={item.id}>
          <Navigation.Trigger data-testid={`button-mega-${item.id}`} className="rp-mega-trigger" aria-current={loc.startsWith(item.href) && !publicMenus.some(other => other.plain && loc.startsWith(other.href)) ? "page" : undefined}>{item.label}<ChevronDown size={13} aria-hidden /></Navigation.Trigger>
          <Navigation.Content className="rp-mega-panel"><div className="rp-mega-inner">
            <Link className="rp-mega-hub" href={item.href} onClick={() => setMenu("")}>كل {item.label} ←</Link>
            <div className="rp-mega-grid"><MenuLists item={item} close={() => setMenu("")} /><FeaturedPick id={item.id} close={() => setMenu("")} /></div>
          </div></Navigation.Content>
        </Navigation.Item>)}</Navigation.List>}
        <Navigation.Viewport className="rp-mega-viewport" />
      </Navigation.Root>
      <div className="rp-shell-actions">
        {!CARDS_ONLY && <button ref={searchButton} data-testid="button-search" className="rp-shell-icon" aria-label="بحث" aria-expanded={search} aria-controls="rp-shell-searchbar" onClick={() => window.matchMedia("(max-width: 767px)").matches ? setLoc("/search") : setSearch(!search)}><Search size={21} /></button>}
        {ACCOUNTS_OPEN && <Link href="/favorites" className="rp-shell-favorites rp-shell-icon" data-testid="button-favorites" aria-label="المفضلة"><Heart size={20} /></Link>}
        {ACCOUNTS_OPEN && actions}
        {!CARDS_ONLY && <DropdownMenu dir="rtl"><DropdownMenuTrigger asChild><button className="rp-shell-more" data-testid="button-more-menu" aria-label="المزيد"><ChevronDown size={18} /></button></DropdownMenuTrigger><DropdownMenuContent className="rp-public-portal"><DropdownMenuItem asChild><Link href="/how-we-compare">{NAMES.method}</Link></DropdownMenuItem><DropdownMenuItem asChild><Link href="/rayyan">صمّم محفظتك</Link></DropdownMenuItem><DropdownMenuItem asChild><Link href="/compare">أداة المقارنة</Link></DropdownMenuItem>{POINTS_ENABLED && <><DropdownMenuItem asChild><Link href="/points">خزنة النقاط</Link></DropdownMenuItem><DropdownMenuItem asChild><Link href="/points/market" data-testid="link-menu-points-market">سوق النقاط</Link></DropdownMenuItem></>}</DropdownMenuContent></DropdownMenu>}
        {!CARDS_ONLY && <button ref={opener} className="rp-shell-burger rp-shell-icon" data-testid="button-mobile-menu" aria-label="القائمة" onClick={() => setSheet(true)}><Menu size={22} /></button>}
      </div>
    </div>
    {search && <div className="rp-shell-searchbar" id="rp-shell-searchbar" onKeyDown={e => { if (e.key === "Escape") closeSearch(); }}>
      <div><SearchSuggest variant="header" autoFocus onNavigate={() => setSearch(false)} /><button type="button" className="rp-shell-icon" aria-label="إغلاق البحث" onClick={closeSearch}><X size={20} /></button></div>
    </div>}
    <Sheet open={sheet} onOpenChange={setSheet}><SheetContent className="rp-public-portal rp-shell-sheet" side="right" onCloseAutoFocus={e => { e.preventDefault(); opener.current?.focus(); }} aria-describedby={undefined}>
      <SheetTitle className="rp-shell-logo">ريال<span>+</span></SheetTitle>
      <Link className="rp-shell-sheet-main" href="/" onClick={() => setSheet(false)}>الرئيسية</Link>
      {publicMenus.map(item => item.plain
        ? <Link key={item.id} className="rp-shell-sheet-main" href={item.href} onClick={() => setSheet(false)} data-testid={`link-mobile-${item.id}`}>{item.id === "my-wallet" ? walletDoorAr() : item.label}</Link>
        : <MobileMenuSection key={item.id} item={item} close={() => setSheet(false)} />)}
      <div className="rp-shell-sheet-account">{isSignedIn ? <>{accountLinks.map(([label, href]) => <Link key={href} href={href} onClick={() => setSheet(false)}>{label}</Link>)}<button onClick={() => signOut({ redirectUrl: "/" })}>تسجيل الخروج</button></> : ACCOUNTS_OPEN ? <><Link href={`/sign-in${redirect}`} onClick={() => setSheet(false)}>تسجيل الدخول</Link><Link data-testid="button-sign-up" href={`/sign-up${redirect}`} onClick={() => setSheet(false)}>إنشاء حساب</Link></> : null}{POINTS_ENABLED && <><Link href="/points" onClick={() => setSheet(false)}>خزنة النقاط</Link><Link href="/points/market" onClick={() => setSheet(false)}>سوق النقاط</Link></>}</div>
    </SheetContent></Sheet>
  </header>;
}
