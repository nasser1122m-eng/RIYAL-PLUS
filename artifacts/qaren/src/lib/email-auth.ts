// Public web client ID only. The web app never sees Google passwords.
export type Authorize = (signal: AbortSignal) => Promise<string>;
const googleId = import.meta.env.VITE_GMAIL_CLIENT_ID?.trim();
export const gmailConfigured = Boolean(googleId && /^[\w-]+\.apps\.googleusercontent\.com$/.test(googleId));
const gmailScope = "https://www.googleapis.com/auth/gmail.readonly";
interface GoogleOAuth {
  initTokenClient(config: {
    client_id: string; scope: string; include_granted_scopes: boolean; prompt: string;
    callback: (reply: {access_token?: string; scope?: string; error?: string}) => void;
    error_callback: () => void;
  }): { requestAccessToken: () => void };
}

let googleReady: Promise<GoogleOAuth> | undefined;
function loadGoogle(): Promise<GoogleOAuth> {
  const get = () => (window as Window & { google?: {accounts?: {oauth2?: GoogleOAuth}} }).google?.accounts?.oauth2;
  const loaded = get();
  if (loaded) return Promise.resolve(loaded);
  return googleReady ??= new Promise<GoogleOAuth>((resolve, reject) => {
    const script = document.createElement("script");
    const fail = () => {
      clearTimeout(timeout);
      script.remove();
      googleReady = undefined;
      reject(new Error("Google unavailable"));
    };
    const timeout = window.setTimeout(fail, 15000);
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.onload = () => {
      clearTimeout(timeout);
      const oauth = get();
      if (oauth) resolve(oauth);
      else fail();
    };
    script.onerror = fail;
    document.head.appendChild(script);
  });
}

// Load only when the user opens Gmail discovery. Start the popup synchronously
// from their Google button click to avoid popup blockers on mobile browsers.
export async function prepareGmail(): Promise<Authorize> {
  if (!gmailConfigured || !window.isSecureContext) throw new Error("Gmail unavailable");
  const oauth = await loadGoogle();
  return signal => new Promise<string>((resolve, reject) => {
    signal.throwIfAborted();
    const cancel = () => {
      signal.removeEventListener("abort", cancel);
      reject(new Error("Connection cancelled"));
    };
    signal.addEventListener("abort", cancel, { once: true });
    const client = oauth.initTokenClient({
      client_id: googleId!, scope: gmailScope, include_granted_scopes: false, prompt: "select_account",
      callback: reply => {
        signal.removeEventListener("abort", cancel);
        if (signal.aborted || reply.error || !reply.access_token || !reply.scope?.split(" ").includes(gmailScope)) cancel();
        else resolve(reply.access_token);
      },
      error_callback: cancel,
    });
    client.requestAccessToken();
  });
}
