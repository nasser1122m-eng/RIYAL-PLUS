// An account is a choice, never a condition (12 Dec 2026, asked by the team): the site works without one, and an
// account keeps his cards so he finds them on any device. Sign-in is the service the site used before the new
// look (Clerk); the server kept its side. Where sign-in is not set up (no key at build, or the Render address,
// which has no domain of our own) nothing of it is loaded and every page reads a signed-out visitor.
import { ClerkProvider, useAuth as useClerkAuth, useClerk, useUser } from "@clerk/react";
import { arSA } from "@clerk/localizations";
import { useLocation } from "wouter";
import { clerkKeyFor } from "@/lib/clerk-key";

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

const look = {
  cssLayerName: "clerk",
  // The card carries its title only; the line under it is hidden.
  elements: { headerSubtitle: { display: "none" } },
  variables: {
    colorPrimary: "#6B3FA0",
    colorForeground: "#2B1B4A",
    colorMutedForeground: "#6E6580",
    colorDanger: "#B32348",
    colorBackground: "#ffffff",
    colorInput: "#ffffff",
    colorInputForeground: "#2B1B4A",
    colorNeutral: "#2B1B4A",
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

export function AccountProvider({ children }) {
  const [, go] = useLocation();
  if (!ACCOUNTS_OPEN) return children;
  return (
    <ClerkProvider
      publishableKey={clerkKeyFor(host, configured)}
      proxyUrl={import.meta.env.VITE_CLERK_PROXY_URL}
      appearance={look}
      localization={words}
      signInUrl={SIGN_IN}
      signUpUrl={SIGN_UP}
      routerPush={(to) => go(to)}
      routerReplace={(to) => go(to, { replace: true })}
    >
      {children}
    </ClerkProvider>
  );
}

const CLOSED = { open: false, loaded: true, signedIn: false, name: "", email: "", userId: null, signOut: async () => {}, setName: async () => {}, deleteAccount: async () => {} };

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
    signOut: () => clerk.signOut({ redirectUrl: "/app" }),
    setName: async (name) => {
      await user.update({ firstName: name, lastName: "" });
    },
    // Everything kept under the account goes on the server, then the sign-in itself; then this browser signs out.
    deleteAccount: async () => {
      const gone = await fetch("/api/me", { method: "DELETE", credentials: "include", headers: { "content-type": "application/json" }, body: JSON.stringify({ confirm: true }) });
      if (!gone.ok) {
        const said = await gone.json().catch(() => null);
        throw new Error(said?.error || said?.message || "ما قدرنا نحذف الحساب الآن. جرّب مرة ثانية بعد شوي.");
      }
      await clerk.signOut({ redirectUrl: "/app" });
    },
  };
}

// ACCOUNTS_OPEN never changes while a page is open, so the same hook is called on every render.
/** Who is here: `open` (sign-in is set up), `loaded`, `signedIn`, his name and e-mail, and `signOut`. */
export const useAccount = ACCOUNTS_OPEN ? useOpenAccount : () => CLOSED;
