import { createRoot } from 'react-dom/client';

import App from './App';
import { ErrorBoundary } from '@/components/error-boundary';
// Release A3: the visit (and the ?src= of its link) is logged as soon as the site loads, on any page.
import '@/lib/analytics';

import './index.css';
// 17 Nov 2026 (loop 1): the one token file of the kit (components/kit).
import './components/kit/tokens.css';
import './components/rp/public.css';
import './components/rp/home.css';
import './components/rp/decision-home.css';
import './components/rp/finish.css';

createRoot(document.getElementById('root')!, {
  // Keeps caught errors off reportError(), which would raise the dev overlay.
  onCaughtError: (error, errorInfo) => {
    console.error(error, errorInfo.componentStack);
  },
}).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>,
);

// The light look is the site's look again (owner, 17 Nov 2026: «the dark grey and the black doesn't fit what we
// provide»): white pages, ink buttons, green for riyals back, gold for «نقاط ريال+». «?theme=dark» keeps the dark
// look in this browser, «?theme=light» brings the default back.
try {
  const asked = new URLSearchParams(window.location.search).get("theme");
  if (asked === "dark" || asked === "light") window.localStorage.setItem("rp-theme", asked);
  if (window.localStorage.getItem("rp-theme") === "dark") document.documentElement.setAttribute("data-rp-theme", "dark");
  else document.documentElement.removeAttribute("data-rp-theme");
} catch {
  // Storage is blocked: the light look, like everyone else.
  document.documentElement.removeAttribute("data-rp-theme");
}
