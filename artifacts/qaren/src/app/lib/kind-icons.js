// ريال+: one picture for each kind of commitment, shared by the tiles he adds from and the month's calendar.
// Our own line icons, by kind: a company's logo is not drawn here.
import { AppWindow, Cloud, Dumbbell, Gamepad2, Home, MoreHorizontal, Music, Receipt, Salad, Smartphone, Truck, Tv, Wifi } from "lucide-react";

export const KIND_ICON = {
  mobile: Smartphone,
  internet: Wifi,
  gym: Dumbbell,
  video: Tv,
  music: Music,
  delivery: Truck,
  meals: Salad,
  help: Home,
  cloud: Cloud,
  games: Gamepad2,
  apps: AppWindow,
  other: MoreHorizontal,
};

/** The icon of a commitment: its kind's, or a receipt when it came with no kind (read from a statement). */
export const iconOf = (sub) => KIND_ICON[sub?.picked_kind] ?? Receipt;
