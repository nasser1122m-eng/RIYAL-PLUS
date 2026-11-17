import { SignInButton as ClerkSignInButton, useAuth as useClerkAuth, useClerk as useClerkInstance, useUser as useClerkUser } from "@clerk/react";
import { ACCOUNTS_OPEN } from "@/lib/features";

/**
 * Sign-in through Clerk, only where sign-in is set up (18 Nov 2026, Architect's release A).
 *
 * On the Render address (and the friends' link) sign-in can't work: Clerk needs a domain of our own. Loading it there
 * failed on every page (SSL errors) and cost a download for nothing, so App.tsx doesn't mount Clerk there at all.
 * These stand in for Clerk's hooks with a signed-out visitor, so the pages need no other change. ACCOUNTS_OPEN never
 * changes while a page is open, so each hook below always takes the same branch and the rules of hooks hold.
 */
const SIGNED_OUT_AUTH = {
  isLoaded: true,
  isSignedIn: false,
  userId: null,
  sessionId: null,
  sessionClaims: null,
  actor: null,
  orgId: null,
  orgRole: null,
  orgSlug: null,
  has: () => false,
  getToken: async () => null,
  signOut: async () => {},
} as unknown as ReturnType<typeof useClerkAuth>;

const SIGNED_OUT_USER = { isLoaded: true, isSignedIn: false, user: null } as unknown as ReturnType<typeof useClerkUser>;

const NO_CLERK = { signOut: async () => {} } as unknown as ReturnType<typeof useClerkInstance>;

export const useAuth: typeof useClerkAuth = ACCOUNTS_OPEN ? useClerkAuth : ((() => SIGNED_OUT_AUTH) as unknown as typeof useClerkAuth);
export const useUser: typeof useClerkUser = ACCOUNTS_OPEN ? useClerkUser : ((() => SIGNED_OUT_USER) as unknown as typeof useClerkUser);
export const useClerk: typeof useClerkInstance = ACCOUNTS_OPEN ? useClerkInstance : ((() => NO_CLERK) as unknown as typeof useClerkInstance);
/** Sign-in buttons are not drawn where sign-in is closed (as since 14 Nov). */
export const SignInButton: typeof ClerkSignInButton = ACCOUNTS_OPEN ? ClerkSignInButton : ((() => null) as unknown as typeof ClerkSignInButton);
