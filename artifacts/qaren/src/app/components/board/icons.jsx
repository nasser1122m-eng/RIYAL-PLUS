// ريال+: the board's line icons, drawn from the paths of the owner's reference screen (1 Jan 2027), unchanged.
const line = { fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", viewBox: "0 0 24 24", "aria-hidden": true };
const make = (d) =>
  function Icon({ size = 24, ...rest }) {
    return (
      <svg width={size} height={size} {...line} {...rest}>
        <path d={d} />
      </svg>
    );
  };

export const AccountIcon = make("M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM4 21v-1a8 6 0 0 1 16 0v1");
export const HelpIcon = make("M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM9 9a3 3 0 1 1 5 2.4c-1.6 1-2 1-2 3M12 18h.01");
export const BasketIcon = make("m2 10 3 11h14l3-11ZM6 10l4-7m8 7-4-7m-5 11 .5 3m5.5-3-.5 3");
export const DiningIcon = make("M3 3v5a4 4 0 0 0 8 0V3M7 3v18m13 0V3c-4 2-5 6-5 11h5");
export const FuelIcon = make("M2 21h13M4 21V5q0-2 2-2h5q2 0 2 2v16M4 10h9m0 3h2q2 0 2 2v2q0 3 2 3t2-3V9l-4-5m2 3v3h2");
export const BagIcon = make("M4 7h16l1 14H3L4 7Zm4 2V6a4 4 0 1 1 8 0v3");
export const ChevronIcon = make("m15 6-6 6 6 6");
export const SlidersIcon = make("M3 7h5m4 0h9M3 17h10m4 0h4M12 7a2 2 0 1 1-4 0 2 2 0 0 1 4 0Zm5 10a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z");
export const HomeIcon = make("m3 10 9-8 9 8v10q0 1-1 1h-5v-8H9v8H4q-1 0-1-1Z");
export const WalletIcon = make("M4 5h16q2 0 2 2v11q0 2-2 2H4q-2 0-2-2V7q0-2 2-2ZM2 10h20M6 16h4");
export const BillsIcon = make("M5 21V3h10l4 4v14zM9 9h2M9 13h6m-6 4h6");
export const TasksIcon = make("M11 6h10M11 12h10M11 18h10M3 5l1.5 2L8 3M3 12l1.5 2L8 10M3 18l1.5 2L8 16");
export const CheckIcon = make("m5 12.5 4.5 4.5L19 7.5");
// Not in the reference: drawn in its line for what the free version keeps locked (1 Jan 2027, 21:44).
export const LockIcon = make("M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3");
