import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useListAdmins,
  getListAdminsQueryKey,
  useUpdateAdminRole,
  useGetMe,
  getGetMeQueryKey,
  type AdminUser,
} from "@workspace/api-client-react";
import { AdminPage } from "@/components/admin/shell";
import { PageHeader, LoadingBlock, ErrorBlock } from "@/components/admin/kit";
import { NoticeBox, StatusChip, EmptyState } from "@/components/rp/primitives";
import { useToast } from "@/hooks/use-toast";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";

export default function AdminAdmins() {
  const { data: me, isLoading: meLoading } = useGetMe({
    query: { queryKey: getGetMeQueryKey() },
  });

  if (meLoading) {
    return (
      <AdminPage path="/admin/admins" title="إدارة المشرفين">
        <PageHeader
          title="إدارة المشرفين"
          description="إدارة صلاحيات الوصول للوحة التحكم"
        />
        <LoadingBlock rows={4} />
      </AdminPage>
    );
  }

  if (!me?.isOwner) {
    return (
      <AdminPage path="/admin/admins" title="إدارة المشرفين">
        <PageHeader
          title="إدارة المشرفين"
          description="إدارة صلاحيات الوصول للوحة التحكم"
        />
        <NoticeBox tone="error">
          عذراً، هذه الصفحة مخصصة لمالك المنصة فقط. لا تملك الصلاحيات الكافية
          لعرض أو تعديل المشرفين.
        </NoticeBox>
      </AdminPage>
    );
  }

  return <AdminAdminsContent />;
}

function AdminAdminsContent() {
  const { data, isLoading, error } = useListAdmins({
    query: { queryKey: getListAdminsQueryKey() },
  });
  const updateRole = useUpdateAdminRole();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [confirmDialog, setConfirmDialog] = useState<{
    isOpen: boolean;
    user: AdminUser | null;
    newRole: "admin" | "user" | null;
  }>({ isOpen: false, user: null, newRole: null });

  const closeDialog = () =>
    setConfirmDialog({ isOpen: false, user: null, newRole: null });

  const handleConfirm = () => {
    const { user, newRole } = confirmDialog;
    if (!user || !newRole) return;

    updateRole.mutate(
      { id: user.id, data: { role: newRole } },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListAdminsQueryKey() });
          toast({
            title: "تم تحديث الصلاحيات بنجاح",
            description: `تم تغيير صلاحية ${user.displayName || user.email} إلى ${newRole === "admin" ? "مشرف" : "مستخدم"}.`,
          });
          closeDialog();
        },
        onError: (err: Error) => {
          toast({
            variant: "destructive",
            title: "فشل التحديث",
            description: err?.message || "حدث خطأ غير متوقع",
          });
          closeDialog();
        },
      },
    );
  };

  return (
    <AdminPage
      path="/admin/admins"
      title="إدارة المشرفين"
      description="أضف أو أزل صلاحيات المشرفين بأمان."
    >
      <PageHeader
        title="إدارة المشرفين"
        description="التحكم الكامل بمن يحق له الدخول والتعديل في لوحة التحكم."
      />

      <div className="mt-8">
        {isLoading ? (
          <LoadingBlock rows={6} />
        ) : error ? (
          <ErrorBlock message={error.message} />
        ) : !data || data.users.length === 0 ? (
          <EmptyState
            title="لا يوجد مستخدمين"
            text="لم يتم العثور على أي مستخدمين مسجلين في النظام."
          />
        ) : (
          <div className="overflow-x-auto rounded-[var(--radius-lg)] border border-[var(--rp-line)] bg-[var(--rp-surface)] shadow-sm">
            <table className="w-full text-right text-[14px]">
              <thead>
                <tr className="border-b border-[var(--rp-line)] bg-[var(--rp-surface-2)]">
                  <th className="px-4 py-3 font-semibold text-[var(--rp-ink-700)]">
                    المستخدم
                  </th>
                  <th className="px-4 py-3 font-semibold text-[var(--rp-ink-700)]">
                    تاريخ الانضمام
                  </th>
                  <th className="px-4 py-3 font-semibold text-[var(--rp-ink-700)]">
                    الصلاحية
                  </th>
                  <th className="px-4 py-3 text-left font-semibold text-[var(--rp-ink-700)]">
                    الإجراء
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.users.map((user) => {
                  const canRevoke =
                    user.role === "admin" &&
                    !user.isOwner &&
                    data.adminCount > 1;
                  const disableRevokeReason = user.isOwner
                    ? "لا يمكن تعديل صلاحية مالك المنصة"
                    : user.role === "admin" && data.adminCount === 1
                      ? "يجب أن يكون هناك مشرف واحد على الأقل"
                      : "";

                  return (
                    <tr
                      key={user.id}
                      className="border-b border-[var(--rp-line)] last:border-0 hover:bg-[var(--rp-surface-2)] transition-colors"
                    >
                      <td className="px-4 py-3">
                        <div className="font-medium text-[var(--rp-ink-900)]">
                          {user.displayName || "بدون اسم"}
                        </div>
                        <div
                          className="text-[13px] text-[var(--rp-ink-500)]"
                          dir="ltr"
                        >
                          {user.email}
                        </div>
                      </td>
                      <td
                        className="px-4 py-3 text-[var(--rp-ink-500)] tabular-nums"
                        dir="ltr"
                      >
                        {new Date(user.createdAt).toLocaleDateString("en-GB")}
                      </td>
                      <td className="px-4 py-3">
                        {user.isOwner ? (
                          <StatusChip tone="neutral">مالك المنصة</StatusChip>
                        ) : user.role === "admin" ? (
                          <StatusChip tone="green">مشرف</StatusChip>
                        ) : (
                          <StatusChip tone="neutral">مستخدم</StatusChip>
                        )}
                      </td>
                      <td className="px-4 py-3 text-left">
                        {user.role === "admin" ? (
                          <button
                            disabled={!canRevoke}
                            title={disableRevokeReason}
                            onClick={() =>
                              setConfirmDialog({
                                isOpen: true,
                                user,
                                newRole: "user",
                              })
                            }
                            className="btn-outline h-8 px-3 text-[13px] text-[var(--rp-red-600)] border-[var(--rp-red-600)] hover:bg-[var(--rp-red-600)] hover:text-white disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            سحب الصلاحية
                          </button>
                        ) : (
                          <button
                            onClick={() =>
                              setConfirmDialog({
                                isOpen: true,
                                user,
                                newRole: "admin",
                              })
                            }
                            className="btn-outline h-8 px-3 text-[13px]"
                          >
                            ترقية لمشرف
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Dialog
        open={confirmDialog.isOpen}
        onOpenChange={(open) => !open && closeDialog()}
      >
        <DialogContent dir="rtl">
          <DialogHeader>
            <DialogTitle>
              {confirmDialog.newRole === "admin"
                ? "تأكيد ترقية المستخدم"
                : "تأكيد سحب الصلاحية"}
            </DialogTitle>
            <DialogDescription className="pt-2 text-[15px] leading-relaxed">
              {confirmDialog.newRole === "admin" ? (
                <>
                  هل أنت متأكد من ترقية{" "}
                  <strong className="text-[var(--rp-ink-900)]">
                    {confirmDialog.user?.displayName ||
                      confirmDialog.user?.email}
                  </strong>{" "}
                  إلى مشرف؟ سيتمكن من الوصول لجميع أدوات لوحة التحكم وتعديل
                  البيانات.
                </>
              ) : (
                <>
                  هل أنت متأكد من سحب صلاحية المشرف من{" "}
                  <strong className="text-[var(--rp-ink-900)]">
                    {confirmDialog.user?.displayName ||
                      confirmDialog.user?.email}
                  </strong>
                  ؟ لن يتمكن بعد الآن من الوصول إلى لوحة التحكم.
                </>
              )}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="mt-6 flex-row-reverse sm:justify-start gap-2">
            <button
              onClick={handleConfirm}
              disabled={updateRole.isPending}
              className={`btn-primary px-6 ${confirmDialog.newRole === "user" ? "bg-[var(--rp-red-600)] hover:bg-[var(--rp-red-600)]" : ""}`}
            >
              {updateRole.isPending ? "جاري الحفظ..." : "تأكيد"}
            </button>
            <button
              onClick={closeDialog}
              disabled={updateRole.isPending}
              className="btn-outline px-6"
            >
              إلغاء
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AdminPage>
  );
}
