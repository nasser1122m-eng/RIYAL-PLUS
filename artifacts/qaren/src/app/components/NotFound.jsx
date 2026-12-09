import { Compass } from "lucide-react";
import EmptyState from "@/app/components/EmptyState";
import { Link } from "@/app/shim/router";

export default function NotFound() {
  return (
    <EmptyState
      icon={Compass}
      title="هذه الصفحة غير موجودة"
      body="الرابط قديم أو فيه خطأ. ارجع للرئيسية وكمّل من هناك."
      action={
        <Link to="/" className="btn-coral focus-ring">
          الرئيسية
        </Link>
      }
    />
  );
}
