# Personalized offers fixtures

Run the regression suite against the running Vite web workflow:

```sh
PLAYWRIGHT_CHROMIUM_EXECUTABLE=$(command -v chromium) \
  pnpm --filter @workspace/qaren exec playwright test \
  tests/browser/personal-offers.spec.ts --workers=1
```

The tests render the real homepage, account offers page, generated API hooks,
and shared React Query client. They intercept the Clerk React module at the
browser boundary with loaded signed-in/signed-out identity fixtures. This is a
UI/auth-state contract test, not a test of Clerk credential verification.
No auth bypass is shipped in the application.

All `/api/**` traffic is intercepted and unexpected routes or writes fail the
test. Saved cards and matching offer responses are fixtures; no development
accounts, saved cards, or catalogue records are read or modified.

The account-switch test changes identity in the same document and retains the
QueryClient. It delays the second account's cards and offers independently.
Do not replace this with a page reload or a fresh context: either would discard
the cache and conceal the regression.

For real Clerk verification, use the testing skill's programmatic login claims
with a new throwaway identity. Keep the same API fixtures, except allow the
Clerk proxy through and do not replace the Clerk module. Never save credentials
or browser authentication state in this repository.
