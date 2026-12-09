// The pages call "server functions". Here they run in the visitor's own browser, over the data kept
// on their device (src/app/api/base44Client.js). Nothing is sent to a server by these calls.
import { base44, currentUser } from "@/app/api/base44Client";

export function createServerFn() {
  let check = null;
  const api = {
    middleware: () => api,
    validator: (schema) => {
      check = schema;
      return api;
    },
    handler:
      (fn) =>
      async (args = {}) => {
        const given = args?.data ?? {};
        const data = !check ? given : typeof check === "function" ? check(given) : check.parse(given);
        return fn({ data, context: { getBase44: () => base44, user: currentUser() } });
      },
  };
  return api;
}

export const useServerFn = (fn) => fn;
