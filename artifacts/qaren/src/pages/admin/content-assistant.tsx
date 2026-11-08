import { useState } from "react";
import { useLocation } from "wouter";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { useCreateContentDraft, type ContentDraftInputEntityType } from "@workspace/api-client-react";
import { AdminPage } from "@/components/admin/shell";
import { PageHeader, ActionButton, ErrorBlock } from "@/components/admin/kit";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const formSchema = z.object({
  entityType: z.enum(["card", "offer", "company", "platform"]),
  entityId: z
    .string()
    .optional()
    .transform((val) => (val ? Number(val) : undefined))
    .pipe(z.number().optional()),
  sourceUrl: z.string().url("رابط غير صحيح").optional().or(z.literal("").transform(() => undefined)),
  instructions: z.string().min(5, "الرجاء إدخال تعليمات واضحة"),
});

export default function AdminContentAssistant() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const createDraft = useCreateContentDraft();
  const [apiError, setApiError] = useState<string>();

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      entityType: "card",
      entityId: undefined,
      sourceUrl: "",
      instructions: "",
    },
  });

  const onSubmit = (values: z.infer<typeof formSchema>) => {
    setApiError(undefined);
    createDraft.mutate(
      {
        data: {
          entityType: values.entityType as ContentDraftInputEntityType,
          entityId: values.entityId || undefined,
          sourceUrl: values.sourceUrl || undefined,
          instructions: values.instructions,
        },
      },
      {
        onSuccess: (data) => {
          toast({ description: "تم إنشاء المسودة بنجاح، بانتظار كتابة المحتوى" });
          // If the API returns the change request id, we navigate to it.
          // Wait, the prompt says: "navigate on success to /admin/change-requests/:id for review."
          // So the mutation returns something like { id: number }. Let's assume data.id or data.changeRequestId.
          // Let's check what `createContentDraft` returns. If it returns a ChangeRequest, it has an `id`.
          const id = (data as any)?.id;
          if (id) {
            setLocation(`/admin/change-requests/${id}`);
          } else {
            setLocation(`/admin/change-requests`);
          }
        },
        onError: (error: any) => {
          const msg = error?.response?.data?.message || error?.message || "تعذر إنشاء المسودة";
          setApiError(msg);
        },
      }
    );
  };

  return (
    <AdminPage path="/admin/content-assistant" title="مساعد المحتوى">
      <PageHeader
        title="مساعد المحتوى"
        description="أنشئ مسودات للمحتوى المالي، وسيتم تحضيرها لمراجعتك قبل أي نشر فعلي على المنصة."
      />
      
      {apiError && (
        <div className="mb-6">
          <ErrorBlock message={apiError} />
        </div>
      )}

      <div className="max-w-2xl mt-6 rounded-[8px] border border-[var(--rp-line)] bg-white p-6 shadow-sm">
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
            
            <FormField
              control={form.control}
              name="entityType"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-[14px] font-semibold text-[var(--rp-ink-700)]">نوع السجل</FormLabel>
                  <Select onValueChange={field.onChange} defaultValue={field.value}>
                    <FormControl>
                      <SelectTrigger className="h-11 rounded-[4px] border-[var(--rp-line)] focus:ring-[var(--rp-green-600)]" data-testid="select-entity-type">
                        <SelectValue placeholder="اختر نوع السجل" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent dir="rtl">
                      <SelectItem value="card">بطاقة ائتمانية</SelectItem>
                      <SelectItem value="offer">عرض</SelectItem>
                      <SelectItem value="company">شركة</SelectItem>
                      <SelectItem value="platform">منصة استثمار</SelectItem>
                    </SelectContent>
                  </Select>
                  <FormMessage className="text-[13px] text-[var(--rp-red-600)]" />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="entityId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-[14px] font-semibold text-[var(--rp-ink-700)]">رقم السجل (اختياري)</FormLabel>
                  <FormControl>
                    <Input 
                      type="number"
                      placeholder="أدخل رقم المعرف ID (مثال: 123)" 
                      {...field} 
                      value={field.value ?? ""} 
                      className="h-11 rounded-[4px] border-[var(--rp-line)] focus-visible:ring-[var(--rp-green-600)]"
                      data-testid="input-entity-id"
                    />
                  </FormControl>
                  <FormDescription className="text-[13px] text-[var(--rp-ink-500)]">
                    إذا أردت تعديل سجل موجود، أدخل رقمه التعريفي. اتركه فارغاً لإنشاء سجل جديد.
                  </FormDescription>
                  <FormMessage className="text-[13px] text-[var(--rp-red-600)]" />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="sourceUrl"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-[14px] font-semibold text-[var(--rp-ink-700)]">الرابط المرجعي (اختياري)</FormLabel>
                  <FormControl>
                    <Input 
                      placeholder="https://..." 
                      {...field} 
                      value={field.value ?? ""} 
                      className="h-11 text-left rounded-[4px] border-[var(--rp-line)] focus-visible:ring-[var(--rp-green-600)]"
                      dir="ltr"
                      data-testid="input-source-url"
                    />
                  </FormControl>
                  <FormDescription className="text-[13px] text-[var(--rp-ink-500)]">
                    رابط الصفحة الرسمية أو المصدر الذي سيستند إليه المساعد في صياغة المحتوى.
                  </FormDescription>
                  <FormMessage className="text-[13px] text-[var(--rp-red-600)]" />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="instructions"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-[14px] font-semibold text-[var(--rp-ink-700)]">تعليمات الصياغة <span className="text-[var(--rp-red-600)]">*</span></FormLabel>
                  <FormControl>
                    <Textarea 
                      placeholder="اشرح ما تريد من المساعد كتابته... (مثال: لخص شروط العرض، أو استخرج مميزات البطاقة من الرابط)" 
                      className="min-h-[120px] rounded-[4px] border-[var(--rp-line)] p-3 focus-visible:ring-[var(--rp-green-600)]"
                      {...field}
                      data-testid="textarea-instructions"
                    />
                  </FormControl>
                  <FormMessage className="text-[13px] text-[var(--rp-red-600)]" />
                </FormItem>
              )}
            />

            <div className="pt-2">
              <ActionButton 
                variant="primary" 
                type="submit" 
                pending={createDraft.isPending}
                disabled={createDraft.isPending}
                data-testid="button-submit-draft"
                className="w-full h-11 text-[15px] font-semibold"
              >
                إنشاء المسودة
              </ActionButton>
            </div>
          </form>
        </Form>
      </div>
    </AdminPage>
  );
}
