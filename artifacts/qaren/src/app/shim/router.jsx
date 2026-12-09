// The pages were written for another router. These few names keep their code as it is and send the
// work to the site's own router (wouter).
import { Link as WouterLink, useLocation } from "wouter";

export function Link({ to, href, ...rest }) {
  return <WouterLink href={to ?? href ?? "/"} {...rest} />;
}

export function useRouterState({ select } = {}) {
  const [pathname] = useLocation();
  const state = { location: { pathname } };
  return select ? select(state) : state;
}

export function useNavigate() {
  const [, go] = useLocation();
  return ({ to, replace } = {}) => go(to ?? "/", { replace });
}

/** A page file keeps its `export const Route = createFileRoute(path)({ component, head })`. */
export const createFileRoute = (path) => (options) => ({ path, ...options });
