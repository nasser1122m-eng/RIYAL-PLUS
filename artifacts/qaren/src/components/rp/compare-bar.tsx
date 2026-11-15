import { Link } from "wouter";
import { Plus, X } from "lucide-react";
import { CardSort, getListCardsQueryKey, useListCards, type ListCardsParams } from "@workspace/api-client-react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { motionTiming } from "@/lib/motion";
import { CardRender } from "./primitives";
import "./compare-bar.css";

/** The same catalogue request as the cards page, so the tray reads it from the cache. */
const CATALOGUE_PARAMS: ListCardsParams = { sort: CardSort.best, limit: 250 };
const SLOTS = 4;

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

/**
 * The compare tray over the cards pages (15 Nov 2026, owner: «the white banner is blocking so much» and «the cards
 * are not showing»). One low row in the night colours: the chosen cards as pictures, each with ×, the empty places
 * up to four, and «قارن». It was a white panel of three rows with names only.
 */
function SelectedCardsTray({
  ids,
  onClear,
  onRemove,
}: {
  ids: number[];
  onClear: () => void;
  onRemove: (id: number) => void;
}) {
  const { data: cards } = useListCards(CATALOGUE_PARAMS, { query: { queryKey: getListCardsQueryKey(CATALOGUE_PARAMS), staleTime: 5 * 60 * 1000 } });
  const reducedMotion = useReducedMotion();
  const byId = new Map((cards ?? []).map((card) => [card.id, card]));
  // Cards we no longer list (an old tray in this tab) are left out instead of showing as blank boxes.
  const shown = cards ? ids.filter((id) => byId.has(id)) : ids;
  const empty = Math.max(0, SLOTS - shown.length);

  return (
    <motion.section
      aria-label="مقارنة البطاقات المحددة"
      data-testid="card-compare-tray"
      initial={reducedMotion ? false : { opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      exit={reducedMotion ? undefined : { opacity: 0, y: 16 }}
      transition={{ duration: motionTiming.base, ease: motionTiming.easeOut }}
      className="cbar"
    >
      <div className="rp-container cbar-in">
        <div className="cbar-slots" aria-label="البطاقات المختارة">
          <AnimatePresence initial={false}>
            {shown.map((id) => {
              const card = byId.get(id);
              const name = card?.nameAr ?? "بطاقة";
              return (
                <motion.div
                  key={id}
                  className="cbar-card"
                  initial={reducedMotion ? false : { opacity: 0, scale: 0.92 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={reducedMotion ? undefined : { opacity: 0, scale: 0.92 }}
                  transition={{ duration: motionTiming.fast, ease: motionTiming.easeOut }}
                  title={name}
                >
                  {card ? (
                    <CardRender color={card.cardArtColor} bankName={card.bank.nameAr} bank={card.bank} cardName={card.nameAr} imageUrl={card.imageUrl} network={card.network} tier={card.tier} size="sm" className="rp-card-art" />
                  ) : (
                    <span className="cbar-card-blank" />
                  )}
                  <button type="button" className="cbar-x" onClick={() => onRemove(id)} aria-label={`شيل ${name} من المقارنة`}>
                    <X size={14} aria-hidden />
                  </button>
                </motion.div>
              );
            })}
          </AnimatePresence>
          {Array.from({ length: empty }, (_, i) => (
            <span key={`e${i}`} className="cbar-empty" aria-hidden>
              {i === 0 ? <Plus size={16} /> : null}
            </span>
          ))}
        </div>
        <div className="cbar-acts">
          {shown.length >= 2 ? (
            <Link href={`/cards/compare?ids=${shown.join(",")}`} data-testid="link-compare-now" className="btn-primary cbar-go">
              قارن ({shown.length})
            </Link>
          ) : (
            <span className="cbar-hint" aria-live="polite">
              اختر بطاقة ثانية
            </span>
          )}
          <button type="button" className="cbar-clear" onClick={onClear}>
            مسح
          </button>
        </div>
      </div>
    </motion.section>
  );
}
