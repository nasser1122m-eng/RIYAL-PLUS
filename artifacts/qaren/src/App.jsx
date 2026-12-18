// ريال+ — the whole site: the pages of the owner's design, inside one shell.
import { useEffect } from "react";
import { Route, Switch, useLocation } from "wouter";
import AppShell from "@/app/components/AppShell";
import { MonthProvider } from "@/app/components/MonthProvider";
import { Toaster } from "@/app/components/ui/sonner";
import NotFound from "@/app/components/NotFound";
import { PeekBar, SoonPage, usePeeked } from "@/app/components/Soon";
import { HOME, isHidden, isSoon } from "@/app/lib/soon";
import Landing from "@/app/pages/landing";
import { Privacy, Terms } from "@/app/pages/legal";
import { Route as Home } from "@/app/pages/index";
import { Route as Engine } from "@/app/pages/engine";
import { Route as Transactions } from "@/app/pages/transactions";
import { Route as Budgets } from "@/app/pages/budgets";
import { Route as Spending } from "@/app/pages/spending";
import { Route as Cards } from "@/app/pages/cards";
import { Route as Subscriptions } from "@/app/pages/subscriptions";
import { Route as Accounts } from "@/app/pages/accounts";
import { Route as Cashback } from "@/app/pages/cashback";
import { Route as Account } from "@/app/pages/account";
import { SignInPage, SignUpPage } from "@/app/pages/sign";
import { AccountProvider } from "@/app/lib/account";

// (Cashback is a page for showing only, with examples; it is not in the menu.)
const PAGES = [Home, Engine, Spending, Transactions, Budgets, Cards, Subscriptions, Accounts, Cashback, Account];
// A page file names its address as the design tool did ("/_authed/engine"); the site's address is the rest.
const pathOf = (page) => page.path.replace(/^\/_authed/, "") || "/";

function Page({ page }) {
  const title = page.head?.().meta?.find((item) => item.title)?.title;
  useEffect(() => {
    if (title) document.title = title;
  }, [title]);
  const Component = page.component;
  return <Component />;
}

/** The app's own front door, while the trial opens on another page. */
function GoHome() {
  const [, go] = useLocation();
  useEffect(() => {
    go(HOME, { replace: true });
  }, [go]);
  return null;
}

function TheApp() {
  // A new page opens at its top (the router keeps the scroll where it was).
  const [pathname] = useLocation();
  const peeked = usePeeked();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <MonthProvider>
      <AppShell>
        <Switch>
          {PAGES.map((page) => (
            <Route key={page.path} path={pathOf(page)}>
              {pathOf(page) === "/" && HOME !== "/" ? (
                <GoHome />
              ) : isHidden(pathOf(page)) ? (
                <NotFound />
              ) : !isSoon(pathOf(page)) ? (
                <Page page={page} />
              ) : peeked.includes(pathOf(page)) ? (
                <>
                  <PeekBar path={pathOf(page)} />
                  <Page page={page} />
                </>
              ) : (
                <SoonPage path={pathOf(page)} />
              )}
            </Route>
          ))}
          <Route>
            <NotFound />
          </Route>
        </Switch>
      </AppShell>
    </MonthProvider>
  );
}

// The front page is the first layer; the app is the second, under /app (its own links are written from there).
export default function App() {
  return (
    <AccountProvider>
      <Switch>
        <Route path="/">
          <Landing />
        </Route>
        <Route path="/privacy">
          <Privacy />
        </Route>
        <Route path="/terms">
          <Terms />
        </Route>
        <Route path="/sign-in/*?">
          <SignInPage />
        </Route>
        <Route path="/sign-up/*?">
          <SignUpPage />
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
