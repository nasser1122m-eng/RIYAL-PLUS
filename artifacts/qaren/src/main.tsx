import { createRoot } from 'react-dom/client';

import App from './App';
import { ErrorBoundary } from '@/components/error-boundary';

import './index.css';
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

// The dark look is the site's look on every screen (owner, 14 Nov 2026, after trying it: «dark mode even at the
// website, not only phone»). «?theme=light» brings the light look back in this browser, «?theme=dark» the dark one.
try {
  const asked = new URLSearchParams(window.location.search).get("theme");
  if (asked === "dark" || asked === "light") window.localStorage.setItem("rp-theme", asked);
  if (window.localStorage.getItem("rp-theme") === "light") document.documentElement.removeAttribute("data-rp-theme");
  else document.documentElement.setAttribute("data-rp-theme", "dark");
} catch {
  // Storage is blocked: the dark look, like everyone else.
  document.documentElement.setAttribute("data-rp-theme", "dark");
}
