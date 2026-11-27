import { createRoot } from 'react-dom/client';

import App from './App';
import { ErrorBoundary } from '@/components/error-boundary';
// Release A3: the visit (and the ?src= of its link) is logged as soon as the site loads, on any page.
import '@/lib/analytics';
// 26 Nov 2026: a visitor without an account starts each visit from the questions again (lib/guest.ts).
import { startGuestVisit } from '@/lib/guest';
startGuestVisit();

import './index.css';
// 17 Nov 2026 (loop 1): the one token file of the kit (components/kit).
import './components/kit/tokens.css';
import './components/rp/public.css';
import './components/rp/home.css';
import './components/rp/decision-home.css';
import './components/rp/finish.css';
// Loop 1.2 (18 Nov 2026): «اللمسة», the finishing layer (Head of Design). Last, so it settles surfaces and motion.
import './components/kit/touch.css';
// «اللمسة», touch 5: one text scale on the older pages (Head of Design). Last, so nothing before it wins back.
import './components/kit/type.css';
// «النقش» (The Seal): the redesign's skin (19 Nov 2026). Last of all, so it re-inks every layer before it.
import './components/seal/seal.css';

// «اللمسة»: a picture fades in once it has loaded (touch.css), and the header turns see-through after 8 px of scrolling.
document.addEventListener(
  'load',
  (event) => {
    if (event.target instanceof HTMLImageElement) event.target.setAttribute('data-k-in', '');
  },
  true,
);
const markScrolled = () => document.documentElement.toggleAttribute('data-k-scrolled', window.scrollY > 8);
window.addEventListener('scroll', markScrolled, { passive: true });
markScrolled();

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
