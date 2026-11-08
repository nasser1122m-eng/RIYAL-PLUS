import * as React from 'react';

const MOBILE_BREAKPOINT = 768;
// Matches Tailwind's `max-md` range so JS-gated layouts flip exactly where CSS does.
const MOBILE_QUERY = `(max-width: ${MOBILE_BREAKPOINT - 0.02}px)`;

export function useIsMobile() {
  // Lazy initial value: pages that already have cached data render the right
  // layout on their first paint instead of flashing the desktop tree.
  const [isMobile, setIsMobile] = React.useState<boolean | undefined>(() =>
    typeof window === 'undefined' ? undefined : window.matchMedia(MOBILE_QUERY).matches,
  );

  React.useEffect(() => {
    const mql = window.matchMedia(MOBILE_QUERY);
    const onChange = () => {
      setIsMobile(mql.matches);
    };
    mql.addEventListener('change', onChange);
    setIsMobile(mql.matches);
    return () => mql.removeEventListener('change', onChange);
  }, []);

  return !!isMobile;
}
