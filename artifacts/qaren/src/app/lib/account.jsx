// ريال+: the account (24 Dec 2026).
//
// The owner: «حط تسجيل، و ابي اي احد يفتح يرجع من جديد اذا ما سجل». Asked when to offer it: after the result, as a
// choice. Asked where a registered visitor's data is kept: on his device only. So an account here keeps nothing
// of his on our server: it is what makes his device keep his figures from one visit to the next
// (api/base44Client.js, keepAs). A guest's figures last for the visit.
//
// Sign-in is the service the site used until 23 Dec 2026 (Clerk); these are its settings as they ran then. It is
// loaded only for someone who has an account on this device or who opens a sign-in page: a guest's visit asks
// nothing of it. Where sign-in is not set up (no key at build, or the Render address, which has no domain of our
// own) nothing of it is loaded and every page reads a guest.
import { Fragment, createContext, useContext, useEffect, useState } from "react";
import { ClerkProvider, useAuth as useClerkAuth, useClerk, useUser } from "@clerk/react";
import { arSA } from "@clerk/localizations";
import { useLocation } from "wouter";
import { carryGuest, clearDeviceData, keepAs, keeperId } from "@/app/api/base44Client";
import { clerkKeyFor } from "@/lib/clerk-key";
import { noteSignPage, trackMember } from "@/app/lib/track";

const configured = (import.meta.env.VITE_CLERK_PUBLISHABLE_KEY || "").trim();
const host = typeof window === "undefined" ? "" : window.location.hostname;

// A key that is not a sign-in key (mistyped, cut short, or saved with quotes) makes the sign-in service stop the
// whole page while it draws: a white screen for every visitor (18 Dec 2026). Such a key is read as no key at all,
// so the site opens signed out.
function usableKey(key) {
  const body = /^pk_(live|test)_(.+)$/.exec(key)?.[2];
  if (!body) return false;
  try {
    return /^[a-z0-9.-]+\$$/i.test(atob(body));
  } catch {
    return false;
  }
}

export const ACCOUNTS_OPEN = usableKey(configured) && !/\.(trycloudflare\.com|onrender\.com)$/i.test(host);

export const SIGN_IN = "/sign-in";
export const SIGN_UP = "/sign-up";
/** Where he lands once signed in: his result. */
export const AFTER_SIGN = "/app/cards";

const look = {
  cssLayerName: "clerk",
  // The card carries its title only; the line under it is hidden.
  elements: { headerSubtitle: { display: "none" } },
  variables: {
    colorPrimary: "#F36B4F",
    colorForeground: "#382D36",
    colorMutedForeground: "#6B5A64",
    colorDanger: "#B32348",
    colorBackground: "#ffffff",
    colorInput: "#ffffff",
    colorInputForeground: "#382D36",
    colorNeutral: "#382D36",
    borderRadius: "14px",
    fontFamily: "'IBM Plex Sans Arabic', system-ui, sans-serif",
  },
};

const words = {
  ...arSA,
  formFieldInputPlaceholder__emailAddress: "name@example.com",
  formFieldInputPlaceholder__emailAddress_username: "name@example.com",
  formFieldInputPlaceholder__password: "كلمة المرور",
  formFieldInputPlaceholder__signUpPassword: "اختر كلمة مرور",
  signIn: { ...arSA.signIn, start: { ...arSA.signIn?.start, title: "أهلاً برجعتك", subtitle: "" } },
  signUp: { ...arSA.signUp, start: { ...arSA.signUp?.start, title: "أنشئ حسابك", subtitle: "" } },
};

/** Whether the sign-in service is mounted over the page being drawn. */
const Mounted = createContext(false);

const onSignPage = (path) => /^\/sign-(in|up)(\/|$)/i.test(path);

/**
 * Hands the device's data to whoever the sign-in service says is here, and draws the pages again from it: a
 * member's own on sign-in, an empty visit on sign-out.
 */
function Keeper({ path, children }) {
  const { isLoaded, isSignedIn, userId } = useClerkAuth();
  const [who, setWho] = useState(keeperId);
  const [waited, setWaited] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setWaited(true), 8000);
    return () => clearTimeout(timer);
  }, []);
  useEffect(() => {
    if (!isLoaded) return;
    const before = keeperId();
    keepAs(isSignedIn ? userId : null);
    // An account took this browser just now: one count, by name alone, for the visits counter (lib/track.js).
    if (isSignedIn && userId && before !== userId) trackMember();
    setWho(keeperId());
  }, [isLoaded, isSignedIn, userId]);
  // The device says a member was here. His figures are not drawn until the sign-in service says he still is
  // (someone else may have the device after his session ended). If the service does not answer in 8 seconds
  // (a blocked or slow network), the pages open as the device left them rather than not at all.
  if (who && !isLoaded && !waited && /^\/app(\/|$)/.test(path)) {
    return (
      <div className="grid min-h-screen place-items-center bg-canvas px-6" role="status" data-testid="account-checking">
        <p className="text-[14px] font-bold text-ink-soft">نتأكد من حسابك…</p>
      </div>
    );
  }
  return <Fragment key={who ?? "guest"}>{children}</Fragment>;
}

export function AccountProvider({ children }) {
  const [path, go] = useLocation();
  // Needed from the start for a member of this device and on the sign-in pages; from then on it stays.
  // 25 Dec 2026: «wanted» was only switched on in an effect, one render after he arrived at a sign-in page from
  // inside the site. In that render the form stood outside the provider and the library threw («SignUp can only
  // be used within the <ClerkProvider />»): the page fell over for every guest who pressed «سجّل». The page he is
  // on is read in the render itself now, so the provider is there with the form.
  const [stays, setStays] = useState(() => Boolean(keeperId()) || sessionSeen() || onSignPage(path));
  const wanted = stays || onSignPage(path);
  useEffect(() => {
    if (onSignPage(path)) setStays(true);
    noteSignPage(path);
    // A guest's figures do not outlive a page load, except on these pages: the sign-in service may send him out
    // to another site and back before his account exists to take them.
    carryGuest(onSignPage(path));
  }, [path]);

  if (!ACCOUNTS_OPEN || !wanted) return <Mounted.Provider value={false}>{children}</Mounted.Provider>;
  return (
    <ClerkProvider
      publishableKey={clerkKeyFor(host, configured)}
      proxyUrl={import.meta.env.VITE_CLERK_PROXY_URL}
      appearance={look}
      localization={words}
      signInUrl={SIGN_IN}
      signUpUrl={SIGN_UP}
      telemetry={false}
      routerPush={(to) => go(to)}
      routerReplace={(to) => go(to, { replace: true })}
    >
      <Mounted.Provider value={true}>
        <Keeper path={path}>{children}</Keeper>
      </Mounted.Provider>
    </ClerkProvider>
  );
}

/** A guest: sign-in is offered where it is set up, and nothing of the service is on the page. */
const GUEST = { open: ACCOUNTS_OPEN, loaded: true, signedIn: false, name: "", email: "", userId: null, signOut: async () => {}, deleteAccount: async () => {} };

function useOpenAccount() {
  const { isLoaded, isSignedIn, userId } = useClerkAuth();
  const { user } = useUser();
  const clerk = useClerk();
  return {
    open: true,
    loaded: Boolean(isLoaded),
    signedIn: Boolean(isSignedIn),
    userId: userId || null,
    name: user?.fullName || user?.firstName || "",
    email: user?.primaryEmailAddress?.emailAddress || "",
    // His figures stay on the device under his account, unseen, for the next time he signs in.
    signOut: () => clerk.signOut({ redirectUrl: "/" }),
    // The sign-in itself goes (the server keeps nothing else of his), and his figures go from this device.
    deleteAccount: async () => {
      const gone = await fetch("/api/me", { method: "DELETE", credentials: "include", headers: { "content-type": "application/json" }, body: JSON.stringify({ confirm: true }) });
      if (!gone.ok) {
        const said = await gone.json().catch(() => null);
        throw new Error(said?.error || said?.message || "ما قدرنا نحذف الحساب الآن. جرّب مرة ثانية بعد شوي.");
      }
      clearDeviceData();
      await clerk.signOut({ redirectUrl: "/" });
    },
  };
}

/**
 * Who is here: `open` (sign-in is set up), `loaded`, `signedIn`, his name and e-mail, `signOut` and `deleteAccount`.
 * The service is either mounted over a page for its whole life or not at all (mounting it draws the pages anew),
 * so one component always takes the same branch.
 */
/** Whether the sign-in service's provider is around the page: its forms and hooks throw outside it. */
export const useSignReady = () => useContext(Mounted);

// The sign-in service leaves a small cookie on this site that says when a session was last made («0» after signing
// out). 29 Dec 2026: a browser that carries a session but not this site's own mark of a member (cleared storage,
// say) was treated as a guest's: offered «سجّل», then sent straight back by the service. With the cookie read, the
// service is asked at once, and he is known for the member he is. Only the cookie's presence is read, never kept.
function sessionSeen() {
  try {
    return /(?:^|;\s*)__client_uat[^=;]*=[1-9]/.test(document.cookie);
  } catch {
    return false;
  }
}

export function useAccount() {
  const mounted = useContext(Mounted);
  // eslint-disable-next-line react-hooks/rules-of-hooks
  return mounted ? useOpenAccount() : GUEST;
}
