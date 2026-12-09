// ريال+ — the whole site: the pages of the owner's design, inside one shell.
import { useEffect } from "react";
import { Route, Switch } from "wouter";
import AppShell from "@/app/components/AppShell";
import { MonthProvider } from "@/app/components/MonthProvider";
import { Toaster } from "@/app/components/ui/sonner";
import NotFound from "@/app/components/NotFound";
import { Route as Home } from "@/app/pages/index";
import { Route as Engine } from "@/app/pages/engine";
import { Route as Transactions } from "@/app/pages/transactions";
import { Route as Budgets } from "@/app/pages/budgets";
import { Route as Cards } from "@/app/pages/cards";
import { Route as Cashback } from "@/app/pages/cashback";
import { Route as Partners } from "@/app/pages/partners";
import { Route as Subscriptions } from "@/app/pages/subscriptions";
import { Route as Accounts } from "@/app/pages/accounts";

const PAGES = [Home, Engine, Transactions, Budgets, Cards, Cashback, Partners, Subscriptions, Accounts];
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

export default function App() {
  return (
    <MonthProvider>
      <AppShell>
        <Switch>
          {PAGES.map((page) => (
            <Route key={page.path} path={pathOf(page)}>
              <Page page={page} />
            </Route>
          ))}
          <Route>
            <NotFound />
          </Route>
        </Switch>
      </AppShell>
      <Toaster position="top-center" dir="rtl" />
    </MonthProvider>
  );
}
