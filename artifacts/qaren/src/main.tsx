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

// A trial of a dark look (owner, 14 Nov 2026: «تقدر تحطه دارك مود؟ نجرب بس»). Nothing changes for visitors:
// «?theme=dark» turns it on in this browser only, «?theme=light» turns it off again.
try {
  const asked = new URLSearchParams(window.location.search).get("theme");
  if (asked === "dark" || asked === "light") window.localStorage.setItem("rp-theme", asked);
  if (window.localStorage.getItem("rp-theme") === "dark") document.documentElement.setAttribute("data-rp-theme", "dark");
  else document.documentElement.removeAttribute("data-rp-theme");
} catch {
  // Storage is blocked: the light look stays.
}
