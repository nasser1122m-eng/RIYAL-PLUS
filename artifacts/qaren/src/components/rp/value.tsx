import { Calculator } from "lucide-react";
import { useMySpending } from "@/hooks/use-my-spending";
import { useCardValues } from "@/hooks/use-card-values";
import { formatSAR } from "@/lib/format";
import { openProfileSheet } from "./profile-sheet";
import "./value.css";
export { openProfileSheet, ProfileSheetHost } from "./profile-sheet";

export function ValueChip({ tone = "default" }: { tone?: "onDark" | "default" }) {
  return <button type="button" className={`rp-value-chip rp-value-chip--${tone}`} onClick={openProfileSheet}><Calculator size={16} aria-hidden />احسبها لإنفاقك</button>;
}
export function CardValue({ cardId, size = "row" }: { cardId: number; size?: "row" | "detail" | "compare" | "menu" }) {
  const { isSet } = useMySpending();
  const values = useCardValues();
  if (!isSet) return <ValueChip />;
  if (values.isLoading) return <span className={`rp-value-skeleton rp-value--${size}`} role="status" aria-label="جارٍ حساب قيمتها لك" />;
  if (values.isError) return <span className="rp-value-error">تعذر حساب القيمة <button type="button" onClick={() => void values.refetch()}>إعادة المحاولة</button></span>;
  const value = values.byId.get(cardId);
  return <span className={`rp-card-value rp-value--${size}`}>{value?.status === "miles" ? "خارج ترتيب الريالات" : value?.status !== "valued" || value.netValue == null ? "غير معلن" : <><strong>{formatSAR(value.netValue)}</strong><small>سنوياً بعد الرسوم</small></>}</span>;
}
export function valueFact(cardId: number) { return { label: "قيمتها لك", value: <CardValue cardId={cardId} /> }; }
export function ProfileLine({ tone = "default" }: { tone?: "onDark" | "default" }) {
  const { isSet, monthlyTotal, syncError } = useMySpending();
  return isSet ? <div className={`rp-profile-line rp-profile-line--${tone}`}>مرتبة على إنفاقك: {formatSAR(monthlyTotal)} شهرياً · <button type="button" onClick={openProfileSheet}>تعديل</button>{syncError && <span role="status">{syncError}</span>}</div> : <ValueChip tone={tone} />;
}
