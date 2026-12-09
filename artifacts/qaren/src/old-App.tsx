import { useEffect, useRef, type ReactNode } from "react";
import {
  MutationCache,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { ErrorBoundary } from "@/components/error-boundary";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/not-found";
// The investor demo (20 Nov 2026): its own page at /demo, linked from nowhere on the site.
import DemoPage from "@/demo/demo";
import BrowsePage from "@/pages/browse";
import { beginVisit, endArrival, justArrived, markArrival, markTrustedLanding, trustedLanding, visitBegun } from "@/lib/landing";
import { loadAsked } from "@/lib/my-wallet";
import { loadCommit } from "@/lib/commitments";
import { BROWSE } from "@/lib/site-tabs";
import { Link, Route, Switch, useLocation, Router as WouterRouter, Redirect } from "wouter";

import { ClerkProvider, SignIn, SignUp } from "@clerk/react";
import { clerkKeyFor } from "@/lib/clerk-key";
import { arSA } from "@clerk/localizations";
import { Shell } from "@/components/layout/shell";
import V4Home from "@/v4/home";
import V4Cards from "@/v4/cards";
import V4Subs from "@/v4/subs";
import V4Dash from "@/v4/dash";
import V4Spending from "@/v4/spending";
import V4Profile from "@/v4/profile";
import V4Start from "@/v4/start";
import { v4For } from "@/v4/moved";
import { CompareProvider } from "@/hooks/use-compare";
import { AdminRedirect } from "@/components/admin/shell";
import LearnArticle from "@/pages/learn-article";

// Every successful mutation (favorites, my cards, admin CRUD, AI-queue reviews)
// invalidates all cached queries so lists and detail views refresh immediately.
const queryClient: QueryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, retry: 1 },
  },
  mutationCache: new MutationCache({
    onSuccess: () => {
      void queryClient.invalidateQueries();
    },
  }),
});

// Dynamic imports for pages (or static, we will do static for simplicity in small apps but Vite handles it fine)
import {
  Home,
  CardsPage,
  CardDetail,
  CompareCardsPage,
  InvestmentsPage,
  PlatformDetail,
  ComparePlatformsPage,
  InsurancePage,
  ComingSoon,
  BusinessPage,
  InsuranceDetail,
  CompareInsurancePage,
  LoansPage,
  LoanDetail,
  CompareLoansPage,
  CompareHub,
  OffersPage,
  OfferDetail,
  CashbackPage,
  CashbackShopPage,
  CashbackAdminPage,
  CompaniesPage,
  CompanyDetail,
  SearchPage,
  CalculatorsHub,
  BestCardCalculator,
  WalletPlanner,
  RayyanAdvisor,
  MyWalletPage,
  DailyPage,
  CommitmentsPage,
  DealsPage,
  BankOffersPage,
  ShopsPage,
  ShopPage,
  RewardsShopPage,
  MyPointsPage,
  WhereToPay,
  CurrentCardCheckPage,
  TravelPage,
  FavoritesPage,
  AccountOverview,
  AccountCards,
  AccountOffers,
  AccountAlerts,
  AccountSettings,
  AdminOverview,
  AdminBanks,
  AdminCards,
  AdminCompanies,
  AdminOffers,
  AdminPlatforms,
  AdminInvestmentProducts,
  AdminInsurance,
  AdminLoans,
  AdminDashboard,
  AdminContentAssistant,
  AdminSmartImport,
  AdminAiTeam,
  AdminAiAgent,
  AdminAiTasks,
  AdminAiTask,
  AdminChangeRequests,
  AdminChangeRequest,
  AdminRecord,
  AdminSources,
  AdminPublishBlockers,
  AdminSeoDrafts,
  AdminSeoDraft,
  AdminComparisonRules,
  AdminLogs,
  AdminAdmins,
  Methodology,
  Learn,
  BanksPage,
  MarketIndexPage,
  AdminMarketIndex,
  AdminEmailDigest,
  AdminEvents,
  AdminDealsTest,
  AdminCardChecks,
  AdminPointsClaims,
  AdminPointsSettings,
  AdminPointsRewards,
  AccountPoints,
  PointsVault,
  PointsMarket,
  EmailUnsubscribePage,
  AboutPage,
  ContactPage,
  ContactInboxPage,
  PrivacyPage,
  TermsPage,
} from "@/pages/index";
import { usePrivatePathRobots } from "@/lib/page-meta";
import { AuthFrame, AuthSoon, MembersOnly } from "@/components/home/auth-frame";
import ServicesPage from "@/pages/services";
import { clearOnSignOut, isGuest, isMemberPage, markSignedIn, wasSignedIn } from "@/lib/guest";
import { useAuth } from "@/lib/auth";
import { PointsHost } from "@/components/rp/points";
import { WalletSyncHost, useWalletVersion } from "@/components/rp/wallet-sync";
import { SavedSyncHost } from "@/components/rp/saved-sync";
import { clearSavedOnSignOut } from "@/lib/saved-sync";
import { ACCOUNTS_OPEN, BUSINESS_ENABLED, CARDS_ONLY, INSURANCE_ENABLED, OFFERS_ENABLED, POINTS_ENABLED, V4_HOME, isClosed, isFriendsPreview, movedTo } from "@/lib/features";
/** On the friends' link sign-in is not set up yet: account pages show the «قريباً» page instead of an empty screen. */
const ACCOUNTS_SOON = isFriendsPreview();

const clerkPubKey = clerkKeyFor(
  window.location.hostname,
  import.meta.env.VITE_CLERK_PUBLISHABLE_KEY,
);
const clerkProxyUrl = import.meta.env.VITE_CLERK_PROXY_URL;
const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");

function stripBase(path: string): string {
  return basePath && path.startsWith(basePath)
    ? path.slice(basePath.length) || "/"
    : path;
}

const clerkAppearance = {
  cssLayerName: "clerk",
  options: {
    logoPlacement: "inside" as const,
    logoLinkUrl: basePath || "/",
    logoImageUrl: `${window.location.origin}${basePath}/logo.svg`,
  },
  variables: {
    colorPrimary: "#0a3d2c",
    colorForeground: "#141f1a",
    colorMutedForeground: "#69736d",
    colorDanger: "#c0392b",
    colorBackground: "#ffffff",
    colorInput: "#ffffff",
    colorInputForeground: "#141f1a",
    colorNeutral: "#141f1a",
    fontFamily: "'IBM Plex Sans Arabic', system-ui, sans-serif",
    borderRadius: "10px",
  },
  elements: {
    rootBox: "w-full flex justify-center",
    cardBox:
       "rp-clerk-card bg-white rounded-[12px] w-[440px] max-w-full overflow-hidden !shadow-none border border-[#e1e5de]",
    card: "!shadow-none !border-0 !bg-transparent !rounded-none",
    footer: "!shadow-none !border-0 !bg-transparent !rounded-none pb-8",
    headerTitle: "text-[22px] font-bold text-[#141f1a]",
    headerSubtitle: "text-[#6b6b6b]",
    socialButtonsBlockButtonText: "font-semibold",
    formFieldLabel: "text-sm font-semibold text-[#141f1a]",
    footerActionLink: "text-[#0f5a3f] hover:underline font-semibold",
    footerActionText: "text-[#6b6b6b]",
    dividerText: "text-[#6b6b6b] text-xs",
    identityPreviewEditButton: "text-[#0f5a3f]",
    formFieldSuccessText: "text-[#0d6a48]",
    alertText: "text-[#c0392b]",
    logoBox: "h-10 w-auto mb-5",
    logoImage: "h-full w-auto object-contain",
    socialButtonsBlockButton:
      "!border !border-[#c9cfc6] hover:bg-[#eef0ea] rounded-[10px]",
    formButtonPrimary:
      "bg-[#0a3d2c] hover:bg-[#0f5a3f] text-white rounded-[10px] h-11 text-base font-semibold !shadow-none",
    formFieldInput:
      "rounded-[10px] !border !border-[#c9cfc6] focus:!border-[#1f9a6a]",
    footerAction: "mt-4",
    dividerLine: "bg-[#e1e5de]",
    alert: "bg-[#fef3e2] border-[#e1e5de] rounded-[10px]",
    otpCodeFieldInput: "rounded-[10px] border-[#c9cfc6]",
    formFieldRow: "space-y-4",
    main: "space-y-6",
  },
};

// A signed-out /admin entry is redirected here by auth; keep its frozen Clerk
// appearance. Direct public auth entries use the public palette below.
const adminAuthEntry = stripBase(window.location.pathname).startsWith("/admin");

/** The public forms' own colours: the new look's ink and white where it is on (7 Dec 2026), else the older green. */
const publicAuthLook = V4_HOME
  ? { variables: { colorPrimary: "#0B0F14", colorForeground: "#0B0F14", colorMutedForeground: "#5E6875", colorDanger: "#B42318", colorBackground: "#ffffff", colorInput: "#ffffff", colorInputForeground: "#0B0F14", colorNeutral: "#0B0F14", borderRadius: "12px", fontFamily: "'Readex Pro', 'IBM Plex Sans Arabic', system-ui, sans-serif" } }
  : { variables: { colorPrimary: "#0b3d2e", colorForeground: "#15302a", colorMutedForeground: "#56675f", colorDanger: "#b3261e", colorBackground: "#ffffff", colorInput: "#ffffff", colorInputForeground: "#15302a", colorNeutral: "#15302a", borderRadius: "8px" } };

/** PDPL: the privacy policy must be reachable before an account (and its saved data) is created. */
function AuthPrivacyNote() {
  const link = V4_HOME ? "font-medium text-[#0B0F14] underline underline-offset-4" : "font-semibold text-[var(--rp-green-700)] underline underline-offset-4";
  return (
    <p className={`max-w-[440px] text-center leading-7 ${V4_HOME ? "text-[13.5px] text-[#5E6875]" : "text-[15px] text-[var(--rp-ink-700)]"}`} data-testid="text-auth-privacy">
      بإنشاء حساب أو تسجيل الدخول فإنك توافق على <Link href="/terms" className={link}>شروط الاستخدام</Link>، وتقرّ بأنك قرأت{" "}
      <Link href="/privacy" className={link}>سياسة الخصوصية</Link> التي تشرح ما نحفظه عنك وكيف تحذفه.
    </p>
  );
}
function SignInPage() {
  return (
    <AuthFrame mode="in" note={!adminAuthEntry ? <AuthPrivacyNote /> : undefined}>
      <SignIn
        appearance={adminAuthEntry ? undefined : publicAuthLook}
        routing="path"
        path={`${basePath}/sign-in`}
        signUpUrl={`${basePath}/sign-up`}
      />
    </AuthFrame>
  );
}

function SignUpPage() {
  return (
    <AuthFrame mode="up" note={<AuthPrivacyNote />}>
      <SignUp
        appearance={adminAuthEntry ? undefined : publicAuthLook}
        routing="path"
        path={`${basePath}/sign-up`}
        signInUrl={`${basePath}/sign-in`}
      />
    </AuthFrame>
  );
}

function Router() {
  // A section that is switched off (lib/features.ts) answers every one of its addresses with the closed page.
  const [here] = useLocation();
  // A wallet taken from the signed-in account (loop 1, step 6) re-opens the page so it reads the new wallet.
  const walletVersion = useWalletVersion();
  // 26 Nov 2026 (the owner): «التزاماتي», «صرفي» and «عروضي» open with an account. Until the sign-in service has
  // answered, a browser that was signed in last time is trusted, so its owner never sees the gate flash by.
  const { isLoaded: authLoaded, isSignedIn } = useAuth();
  // The first page is on screen: from here on `/` is the home page, not the landing.
  useEffect(() => beginVisit(), []);
  useEffect(() => { if (here !== "/" && !here.startsWith("/sign-")) endArrival(); }, [here]);
  // A removed tool sends its old links to the page that does its job now.
  const moved = movedTo(here);
  if (moved) return <Redirect to={moved} replace />;
  // 5 Dec 2026 (the owner: «شيل الصفحات القديمه… خلاص شيلها من الموقع», then «remove the old pages and install the new
  // pages with functions»): the older app pages are off the site. Each of their addresses opens the new page that
  // does its job, so a saved link, the older menus on the library's pages and the parts that still name those
  // addresses (lib/site-tabs.ts) all arrive at the new look. Their code stays in the repository, unreached.
  const now4 = v4For(here);
  if (now4) return <Redirect to={now4} replace />;
  // 20 Nov 2026 (Nasser's builder prompt): a visitor with a saved result on this phone lands on «حصادي», his home.
  // Once a visit (22 Nov 2026: «we can't see the home page when we click Riyal+»): after the first page, `/` is the
  // home page itself, so the logo opens it and a refresh keeps it (lib/landing.ts).
  // 28 Nov 2026 (the owner): the home address is the home page for a visitor, and for a member who is not signed
  // in. A signed-in member opens where he stopped on the path (lib/landing.ts): the questions, then «التزاماتي»,
  // then «صرفي» once both are filled. At the start of his visit, and at the moment he signs in. Until the sign-in
  // service answers, a browser that was signed in last time is trusted; if it then answers «not signed in», he is
  // taken back to the home page, not left at the gate.
  const member = authLoaded ? !!isSignedIn : wasSignedIn();
  if (here === "/" && CARDS_ONLY && member) {
    const start = !visitBegun();
    if (start || (authLoaded && justArrived())) {
      const to = !loadAsked() ? "/my-wallet" : loadCommit().items.length === 0 ? "/commitments" : "/daily";
      markTrustedLanding(start && !authLoaded ? to : null);
      return <Redirect to={to} replace />;
    }
  }
  if (trustedLanding() === here && authLoaded) {
    markTrustedLanding(null);
    if (!isSignedIn) return <Redirect to="/" replace />;
  }
  if (isMemberPage(here) && isGuest(authLoaded, isSignedIn)) return <RoutedErrorBoundary><Shell><MembersOnly path={here} /></Shell></RoutedErrorBoundary>;
  // «صرفي» became «حصادي»: its first address still opens it.
  if (here === "/my-wallet/spending") return <Redirect to="/my-wallet" replace />;
  // «Hide until real» (Nasser's builder prompt, 20 Nov 2026): on the cards website a switched-off address opens the
  // library instead of a page that reads «مقفل الحين».
  if (isClosed(here)) return CARDS_ONLY ? <Redirect to={BROWSE} replace /> : <RoutedErrorBoundary><Shell><ComingSoon /></Shell></RoutedErrorBoundary>;
  // V4: the new pages stand on their own, without the older shell. While V4_HOME is on (the owner's word, 5 Dec 2026)
  // the new home is the site's home and its first address, /v4, opens `/`. While it is off, the new home is at /v4
  // only, for the owner to look at, and `/` is the older home.
  if (V4_HOME && here === "/v4") return <Redirect to="/" replace />;
  if (here === "/v4" || (V4_HOME && here === "/")) return <RoutedErrorBoundary><V4Home /></RoutedErrorBoundary>;
  if (here === "/v4/cards") return <RoutedErrorBoundary><V4Cards /></RoutedErrorBoundary>;
  if (here === "/v4/subscriptions") return <RoutedErrorBoundary><V4Subs /></RoutedErrorBoundary>;
  if (here === "/v4/dashboard") return <RoutedErrorBoundary><V4Dash /></RoutedErrorBoundary>;
  if (here === "/v4/spending") return <RoutedErrorBoundary><V4Spending /></RoutedErrorBoundary>;
  if (here === "/v4/profile") return <RoutedErrorBoundary><V4Profile /></RoutedErrorBoundary>;
  if (here === "/v4/start") return <RoutedErrorBoundary><V4Start /></RoutedErrorBoundary>;
  return (
    <RoutedErrorBoundary>
      <Shell>
        <Switch key={walletVersion}>
          <Route path="/" component={Home} />
          <Route path="/cards" component={CardsPage} />
          <Route path="/banks" component={BanksPage} />
          <Route path="/cards/compare" component={CompareCardsPage} />
          <Route path="/cards/:slug" component={CardDetail} />
          <Route path="/investments" component={InvestmentsPage} />
          <Route path="/investments/compare" component={ComparePlatformsPage} />
          <Route path="/investments/:slug" component={PlatformDetail} />
          <Route path="/business" component={BUSINESS_ENABLED ? BusinessPage : ComingSoon} />
          <Route path="/insurance" component={INSURANCE_ENABLED ? InsurancePage : ComingSoon} />
          <Route path="/insurance/compare" component={INSURANCE_ENABLED ? CompareInsurancePage : ComingSoon} />
          <Route path="/insurance/:slug" component={INSURANCE_ENABLED ? InsuranceDetail : ComingSoon} />
          <Route path="/loans" component={LoansPage} />
          <Route path="/loans/compare" component={CompareLoansPage} />
          <Route path="/loans/:slug" component={LoanDetail} />
          <Route path="/offers" component={OFFERS_ENABLED ? OffersPage : BankOffersPage} />
          <Route path="/offers/cashback" component={CashbackPage} />
          <Route path="/offers/cashback/shop/:key" component={CashbackShopPage} />
          <Route path="/offers/cashback/admin" component={CashbackAdminPage} />
          <Route path="/offers/:id" component={OfferDetail} />
          <Route path="/companies" component={CompaniesPage} />
          <Route path="/companies/:slug" component={CompanyDetail} />
          <Route path="/search" component={SearchPage} />
          <Route path="/calculators" component={CalculatorsHub} />
          <Route path="/best-card" component={BestCardCalculator} />
          <Route path="/wallet" component={WalletPlanner} />
          <Route path="/rayyan" component={RayyanAdvisor} />
          {/* 26 Nov 2026: «التزاماتي» moved to its own address; the one it had inside «محفظتي» leads there. */}
          <Route path="/my-wallet/subscriptions">
            <Redirect to="/commitments" replace />
          </Route>
          <Route path="/my-wallet/:part?" component={MyWalletPage} />
          <Route path="/harvest" component={MyWalletPage} />
          <Route path="/daily"><DailyPage /></Route>
          <Route path="/commitments" component={CommitmentsPage} />
          <Route path="/deals" component={DealsPage} />
          <Route path="/browse" component={BrowsePage} />
          <Route path="/services" component={ServicesPage} />
          <Route path="/demo/:screen?" component={DemoPage} />
          <Route path="/shops" component={ShopsPage} />
          <Route path="/shops/:slug" component={ShopPage} />
          {/* «بدّل نقاطك» (Nasser, 18 Nov 2026, 21:05). The older shop (RewardsPage) waits for accounts and a supplier. */}
          <Route path="/rewards" component={RewardsShopPage} />
          {!POINTS_ENABLED && <Route path="/points" component={MyPointsPage} />}
          <Route path="/where-to-pay" component={WhereToPay} />
          <Route path="/current-card" component={CurrentCardCheckPage} />
          <Route path="/travel" component={TravelPage} />
          <Route path="/how-we-compare" component={Methodology} />
          <Route path="/market-index" component={MarketIndexPage} />
          <Route path="/market-index/:month" component={MarketIndexPage} />
          <Route path="/about" component={AboutPage} />
          <Route path="/contact/inbox" component={ContactInboxPage} />
          <Route path="/contact" component={ContactPage} />
          <Route path="/privacy" component={PrivacyPage} />
          <Route path="/email/unsubscribe" component={EmailUnsubscribePage} />
          <Route path="/terms" component={TermsPage} />
          <Route path="/learn/:slug" component={LearnArticle} />
          <Route path="/learn" component={Learn} />

          <Route path="/favorites" component={ACCOUNTS_SOON ? ComingSoon : FavoritesPage} />
          <Route path="/account" component={ACCOUNTS_SOON ? ComingSoon : AccountOverview} />
          <Route path="/account/cards" component={ACCOUNTS_SOON ? ComingSoon : AccountCards} />
          <Route path="/account/offers" component={ACCOUNTS_SOON ? ComingSoon : AccountOffers} />
          <Route path="/account/alerts" component={ACCOUNTS_SOON ? ComingSoon : AccountAlerts} />
          <Route path="/account/settings" component={ACCOUNTS_SOON ? ComingSoon : AccountSettings} />
          {ACCOUNTS_SOON && <Route path="/sign-in/*?" component={ComingSoon} />}
          {ACCOUNTS_SOON && <Route path="/sign-up/*?" component={ComingSoon} />}
          {POINTS_ENABLED && <Route path="/account/points" component={AccountPoints} />}
          {POINTS_ENABLED && <Route path="/points" component={PointsVault} />}
          {POINTS_ENABLED && <Route path="/points/market" component={PointsMarket} />}

          <Route path="/admin" component={AdminOverview} />
          <Route path="/admin/dashboard" component={AdminDashboard} />
          <Route path="/admin/content-assistant" component={AdminContentAssistant} />
          <Route path="/admin/smart-import" component={AdminSmartImport} />
          <Route path="/admin/ai-team" component={AdminAiTeam} />
          <Route path="/admin/ai-team/:slug" component={AdminAiAgent} />
          <Route path="/admin/ai-tasks" component={AdminAiTasks} />
          <Route path="/admin/ai-tasks/:id" component={AdminAiTask} />
          <Route
            path="/admin/change-requests"
            component={AdminChangeRequests}
          />
          <Route
            path="/admin/change-requests/:id"
            component={AdminChangeRequest}
          />
          <Route path="/admin/ai-updates">
            <AdminRedirect to="/admin/change-requests" />
          </Route>
          <Route path="/admin/banks" component={AdminBanks} />
          <Route path="/admin/cards" component={AdminCards} />
          <Route path="/admin/companies" component={AdminCompanies} />
          <Route path="/admin/offers" component={AdminOffers} />
          <Route
            path="/admin/investment-platforms"
            component={AdminPlatforms}
          />
          <Route
            path="/admin/investment-products"
            component={AdminInvestmentProducts}
          />
          <Route path="/admin/insurance" component={AdminInsurance} />
          <Route path="/admin/loans" component={AdminLoans} />
          <Route path="/admin/platforms">
            <AdminRedirect to="/admin/investment-platforms" />
          </Route>
          <Route
            path="/admin/records/:entityType/:id"
            component={AdminRecord}
          />
          <Route path="/admin/sources" component={AdminSources} />
          <Route
            path="/admin/publish-blockers"
            component={AdminPublishBlockers}
          />
          <Route path="/admin/seo-drafts" component={AdminSeoDrafts} />
          <Route path="/admin/market-index" component={AdminMarketIndex} />
          <Route path="/admin/email-digest" component={AdminEmailDigest} />
          <Route path="/admin/events" component={AdminEvents} />
          <Route path="/admin/deals-test" component={AdminDealsTest} />
          <Route path="/admin/card-checks" component={AdminCardChecks} />
          <Route path="/admin/points" component={AdminPointsClaims} />
          <Route path="/admin/points/settings" component={AdminPointsSettings} />
          <Route path="/admin/points/rewards" component={AdminPointsRewards} />
          <Route path="/admin/seo-drafts/:id" component={AdminSeoDraft} />
          <Route
            path="/admin/comparison-rules"
            component={AdminComparisonRules}
          />
          <Route path="/admin/logs" component={AdminLogs} />
          <Route path="/admin/admins" component={AdminAdmins} />

          <Route path="/compare" component={CompareHub} />

          <Route component={NotFound} />
        </Switch>
      </Shell>
    </RoutedErrorBoundary>
  );
}

/** Remembers whether this browser is signed in, for the next page load (lib/guest.ts). */
function GuestHost() {
  const { isLoaded, isSignedIn } = useAuth();
  // The moment he signs in, in this tab: the sign-in service had answered «not signed in», and now answers «signed in».
  const before = useRef<boolean | null>(null);
  useEffect(() => {
    if (!isLoaded) return;
    if (before.current === false && isSignedIn) markArrival();
    // He has just signed out, in this tab: the wallet's copy in this browser goes (lib/guest.ts).
    if (before.current === true && !isSignedIn) {
      clearOnSignOut();
      // «التزاماتي» and «صرفي» are in his account now (lib/saved-sync.ts): their copy here goes with the wallet's.
      clearSavedOnSignOut();
    }
    before.current = !!isSignedIn;
    markSignedIn(!!isSignedIn);
  }, [isLoaded, isSignedIn]);
  return null;
}

/** Top level, so Clerk's sign-in/up screens (outside Shell) are covered too. */
function PrivatePathRobots() {
  const [location] = useLocation();
  usePrivatePathRobots(location);
  return null;
}

function RoutedErrorBoundary({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  return <ErrorBoundary resetKey={location}>{children}</ErrorBoundary>;
}

function App() {
  const [, setLocation] = useLocation();
  const tree = (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <CompareProvider>
          <WouterRouter base={basePath}>
            <Switch>
              {/* 28 Nov 2026: the old trial home is retired (lib/features.ts, RETIRED); its addresses open the home page. */}
              <Route path="/v2"><Redirect to="/" replace /></Route>
              <Route path="/v2/cards"><Redirect to="/" replace /></Route>
              <Route path="/sign-in/*?" component={ACCOUNTS_SOON ? AuthSoon : SignInPage} />
              <Route path="/sign-up/*?" component={ACCOUNTS_SOON ? AuthSoon : SignUpPage} />
              <Route path="*" component={Router} />
            </Switch>
            <PrivatePathRobots />
            <PointsHost />
            <WalletSyncHost />
            <SavedSyncHost />
            <GuestHost />
          </WouterRouter>
        </CompareProvider>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
  // 18 Nov 2026 (release A): Clerk only where sign-in is set up. On the Render address it can't work (no domain of
  // our own) and failed on every page; the hooks there come from lib/auth.tsx as a signed-out visitor.
  if (!ACCOUNTS_OPEN) return tree;
  return (
    <ClerkProvider
      publishableKey={clerkPubKey}
      proxyUrl={clerkProxyUrl}
      appearance={clerkAppearance}
      signInUrl={`${basePath}/sign-in`}
      signUpUrl={`${basePath}/sign-up`}
      localization={{
        ...arSA,
        // The form's hints inside the fields came in English («email address», «a password»).
        formFieldInputPlaceholder__emailAddress: "name@example.com",
        formFieldInputPlaceholder__emailAddress_username: "name@example.com",
        formFieldInputPlaceholder__password: "كلمة المرور",
        formFieldInputPlaceholder__signUpPassword: "اختر كلمة مرور",
        signIn: {
          ...arSA.signIn,
          start: {
            ...arSA.signIn?.start,
            title: "أهلاً برجعتك",
            subtitle: "سجّل دخولك وكمّل من وين وقفت.",
          },
        },
        signUp: {
          ...arSA.signUp,
          start: {
            ...arSA.signUp?.start,
            title: "أنشئ حسابك",
            subtitle: "مجاني، وياخذ دقيقة.",
          },
        },
      }}
      routerPush={(to) => setLocation(stripBase(to))}
      routerReplace={(to) => setLocation(stripBase(to), { replace: true })}
    >
      {tree}
    </ClerkProvider>
  );
}

export default App;
