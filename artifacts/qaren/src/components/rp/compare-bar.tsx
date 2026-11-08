import { Link } from "wouter";
import { X } from "lucide-react";
import { useListCards } from "@workspace/api-client-react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { motionTiming } from "@/lib/motion";

export function CompareBar({
  ids,
  onClear,
  onRemove,
}: {
  ids: number[];
  onClear: () => void;
  onRemove: (id: number) => void;
}) {
  return (
    <AnimatePresence initial={false}>
      {ids.length > 0 && (
        <SelectedCardsTray ids={ids} onClear={onClear} onRemove={onRemove} />
      )}
    </AnimatePresence>
  );
}

function SelectedCardsTray({
  ids,
  onClear,
  onRemove,
}: {
  ids: number[];
  onClear: () => void;
  onRemove: (id: number) => void;
}) {
  const { data: cards } = useListCards();
  const reducedMotion = useReducedMotion();
  const cardNames = new Map(cards?.map((card) => [card.id, card.nameAr]));

  return (
    <motion.section
      aria-label="مقارنة البطاقات المحددة"
      data-testid="card-compare-tray"
      initial={reducedMotion ? false : { opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      exit={reducedMotion ? undefined : { opacity: 0, y: 16 }}
      transition={{ duration: motionTiming.base, ease: motionTiming.easeOut }}
      className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 border-t border-[var(--rp-line)] bg-white shadow-[0_-12px_36px_rgba(20,31,26,.10)] md:bottom-0"
    >
      <div className="rp-container flex flex-col gap-2 py-3">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <strong className="text-sm text-[var(--rp-ink-900)]">مقارنة البطاقات · {ids.length} من 4</strong>
            <p aria-live="polite" className="text-[13px] text-[var(--rp-ink-500)]">
              {ids.length === 1
                ? "اختر بطاقة أخرى لتبدأ المقارنة"
                : "البطاقات جاهزة للمقارنة"}
            </p>
          </div>
          <button type="button" className="shrink-0 text-sm font-semibold text-[var(--rp-green-700)] underline" onClick={onClear}>
            مسح الكل
          </button>
        </div>
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex min-w-0 flex-1 gap-2 overflow-x-auto pb-1" aria-label="البطاقات المختارة">
            <AnimatePresence initial={false}>
            {ids.map((id) => {
              const name = cardNames.get(id) || `بطاقة ${id}`;
              return (
                <motion.button
                  type="button"
                  key={id}
                  initial={reducedMotion ? false : { opacity: 0, scale: 0.92 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={reducedMotion ? undefined : { opacity: 0, scale: 0.92 }}
                  transition={{ duration: motionTiming.fast, ease: motionTiming.easeOut }}
                  onClick={() => onRemove(id)}
                  aria-label={`إزالة ${name} من المقارنة`}
                  title={`إزالة ${name}`}
                  className="inline-flex h-9 max-w-[180px] shrink-0 items-center gap-1.5 rounded-full border border-[var(--rp-line-strong)] bg-[var(--rp-surface-2)] px-3 text-[13px] font-semibold text-[var(--rp-ink-900)] hover:border-[var(--rp-ink-700)]"
                >
                  <span className="truncate">{name}</span>
                  <X className="h-3.5 w-3.5 shrink-0" aria-hidden />
                </motion.button>
              );
            })}
            </AnimatePresence>
          </div>
          {ids.length >= 2 ? (
            <Link
              href={`/cards/compare?ids=${ids.join(",")}`}
              data-testid="link-compare-now"
              className="btn-primary inline-flex shrink-0 items-center justify-center whitespace-nowrap no-underline"
            >
              قارن الآن ({ids.length})
            </Link>
          ) : (
            <button type="button" disabled className="btn-primary shrink-0 cursor-not-allowed opacity-50">
              قارن الآن
            </button>
          )}
        </div>
      </div>
    </motion.section>
  );
}
