// ريال+ — the site: a front page, a start journey, and an app of two sections, the cards adviser and the
// commitments. 23 Dec 2026, the owner's order of the start: his name, his spending (typed, or read from a
// statement on the device), his cards, his commitments, one figure for what he can save, then the way to the
// details. The two sections open once that journey is done; until then every address of the app leads to it.
// 23 Dec 2026, the owner: «remove all features except Cards engine, and subscriptions». The overview, spending,
// budgets, transactions, the statements page, partners' cashback, the engine page and sign-in are gone from
// the site; their pages are in the repository's history (the last commit that has them is ce36874).
// 24 Dec 2026, the owner: «حط تسجيل، و ابي اي احد يفتح يرجع من جديد اذا ما سجل». Sign-in is back as a choice
// offered after the result: a guest's figures last for the visit, a member's stay on his device (lib/account.jsx).
import { useEffect, useRef } from "react";
import { Route, Switch, useLocation } from "wouter";
import AppShell from "@/app/components/AppShell";
import { Toaster } from "@/app/components/ui/sonner";
import NotFound from "@/app/components/NotFound";
import Landing from "@/app/pages/landing";
import { Privacy, Terms } from "@/app/pages/legal";
import { SignInPage, SignUpPage } from "@/app/pages/sign";
import { AccountProvider } from "@/app/lib/account";
import { Route as Home } from "@/app/pages/home";
import { Route as Cards } from "@/app/pages/cards";
import { Route as Subscriptions } from "@/app/pages/subscriptions";
import { Route as Plan } from "@/app/pages/plan";
import { Route as Account, DetailsRoute as AccountDetails } from "@/app/pages/account";
import Start from "@/app/pages/start";
import { base44, currentUser } from "@/app/api/base44Client";
import { isTeam, journeyOf } from "@/app/lib/journey";
import { noteMove } from "@/app/lib/back";
import { watchPresses } from "@/app/lib/track";

// The name each page shows in the browser's tab, in its history and when the link is shared. The two sections of
// the app name themselves (Page, below). 23 Dec 2026: the front page, the start and the legal pages named
// nothing, so they kept the name of whatever page was open before them («مستشار البطاقات» over the front page).
const FRONT_TITLE = "ريال+: وين تروح فلوسك ووين توفّر";
const TITLES = { "/": FRONT_TITLE, "/privacy": "الخصوصية · ريال+", "/terms": "الشروط · ريال+", "/app/start": "ابدأ: كم تقدر توفّر؟ · ريال+", "/sign-in": "تسجيل الدخول · ريال+", "/sign-up": "إنشاء حساب · ريال+" };

// 29 Dec 2026, the owner: «الرئيسية» is the app's front door, with the one figure and the steps under it.
const PAGES = [Home, Cards, Subscriptions, Plan, AccountDetails, Account];
/** Where the app opens. */
const HOME = "/home";
// A page file names its address as the design tool did ("/_authed/cards"); the site's address is the rest.
const pathOf = (page) => page.path.replace(/^\/_authed/, "") || "/";

function Page({ page }) {
  const title = page.head?.().meta?.find((item) => item.title)?.title;
  useEffect(() => {
    if (title) document.title = title;
  }, [title]);
  const Component = page.component;
  return <Component />;
}

/** The app's own front door leads to its first section. */
function GoHome() {
  const [, go] = useLocation();
  useEffect(() => {
    go(HOME, { replace: true });
  }, [go]);
  return null;
}

/** The two sections are the result of the start journey: before it is done, their addresses lead to it. */
function Sections({ children }) {
  const [, go] = useLocation();
  const open = Boolean(journeyOf(currentUser()).unlocked);
  useEffect(() => {
    if (!open) go("/start", { replace: true });
  }, [open, go]);
  return open ? <AppShell>{children}</AppShell> : null;
}

function TheApp() {
  // A new page opens at its top (the router keeps the scroll where it was).
  const [pathname] = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  // A device that still holds the statement for trying (offered until 23 Dec 2026) is cleared of it once:
  // nothing on the site says any more that those figures are an example.
  useEffect(() => {
    base44.entities.BankAccount.filter({ institution: "كشف تجريبي" })
      .then((rows) => {
        const list = Array.isArray(rows) ? rows : rows?.items ?? [];
        if (list.length) return import("@/app/lib/import-fns").then((mod) => mod.clearSample(base44));
        return null;
      })
      .catch(() => {});
  }, []);

  return (
    <Switch>
      <Route path="/start">
        <Start />
      </Route>
      <Route>
        <Sections>
          <Switch>
            <Route path="/">
              <GoHome />
            </Route>
            {PAGES.map((page) => (
              <Route key={page.path} path={pathOf(page)}>
                <Page page={page} />
              </Route>
            ))}
            <Route>
              <NotFound />
            </Route>
          </Switch>
        </Sections>
      </Route>
    </Switch>
  );
}

// The front page is the first layer; the app is the second, under /app (its own links are written from there).
export default function App() {
  // A browser of the team's, opened once with ?team=1 on any page, is remembered as such: its tries are not counted.
  useEffect(() => {
    isTeam();
    // Presses worth a count (the price, sign-up, a bank's or a company's link) go to the visits counter by name.
    return watchPresses();
  }, []);

  const [path] = useLocation();
  // A page reached by a link opens at its top; a page returned to with the browser's Back or Forward is left where
  // the browser puts it (23 Dec 2026: «الخصوصية», pressed at the bottom of the front page, opened scrolled down).
  const poppedTo = useRef(null);
  useEffect(() => {
    const onPop = () => {
      poppedTo.current = window.location.pathname;
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  useEffect(() => {
    noteMove(path);
    const title = TITLES[path.replace(/\/+$/, "").toLowerCase() || "/"];
    if (title) document.title = title;
    const returned = poppedTo.current === window.location.pathname;
    poppedTo.current = null;
    if (!returned) window.scrollTo(0, 0);
  }, [path]);

  return (
    <AccountProvider>
      <Switch>
        <Route path="/">
          <Landing />
        </Route>
        {/* The sign-in service walks its own steps under these two addresses (a code to type, a way back). */}
        <Route path="/sign-in/*?">
          <SignInPage />
        </Route>
        <Route path="/sign-up/*?">
          <SignUpPage />
        </Route>
        <Route path="/privacy">
          <Privacy />
        </Route>
        <Route path="/terms">
          <Terms />
        </Route>
        <Route path="/app" nest>
          <TheApp />
        </Route>
        <Route>
          <div className="min-h-screen bg-[#FFF4EC] px-5 py-16">
            <NotFound />
          </div>
        </Route>
      </Switch>
      <Toaster position="top-center" dir="rtl" />
    </AccountProvider>
  );
}
