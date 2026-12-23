import { useEffect } from "react";
import { Compass } from "lucide-react";
import EmptyState from "@/app/components/EmptyState";

export default function NotFound() {
  useEffect(() => {
    document.title = "الصفحة غير موجودة · ريال+";
  }, []);
  return (
    <EmptyState
      icon={Compass}
      heading="h1"
      title="هذه الصفحة غير موجودة"
      body="الرابط قديم أو فيه خطأ. ارجع للصفحة الرئيسية وكمّل من هناك."
      action={
        // A plain link: this page shows inside the app and outside it, and the front page is one address for both.
        <a href="/" className="btn-coral focus-ring" data-testid="not-found-home">
          الصفحة الرئيسية
        </a>
      }
    />
  );
}
