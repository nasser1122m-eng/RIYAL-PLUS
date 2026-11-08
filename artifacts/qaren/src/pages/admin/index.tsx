export {
  AdminGuard,
  AdminLayout,
  AdminPage,
  AdminRedirect,
} from "@/components/admin/shell";
import { AdminRedirect } from "@/components/admin/shell";

/** `/admin` now lives at `/admin/dashboard`. */
export default function AdminOverview() {
  return <AdminRedirect to="/admin/dashboard" />;
}
