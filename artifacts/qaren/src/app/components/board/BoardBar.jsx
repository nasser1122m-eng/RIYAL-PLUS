// ريال+: the bar at the top of every page of the app on a phone, as the owner's reference draws it (1 Jan 2027):
// the name on the right, and on the left the plan he is on and the way to «حسابي».
import { Link } from "@/app/shim/router";
import { AccountIcon } from "@/app/components/board/icons";

export default function BoardBar({ plan, onPlan = null, member = false, accountActive = false }) {
  return (
    <div className="rph-bar lg:hidden" data-testid="board-bar">
      {/* The name leads out of the app to the site's front page ("~" is the router's way out of /app). */}
      <Link to="~/" className="rph-brand" aria-label="ريال+: الصفحة الأولى" data-testid="brand-home">
        <span aria-hidden="true">ريال</span>
        <strong aria-hidden="true">+</strong>
      </Link>
      <div className="rph-grow" />
      {/* On the free version the plan's name is the way to the full one. */}
      {plan && onPlan ? (
        <button type="button" onClick={onPlan} className="rph-plan rph-plan-press" data-testid="plan-state">
          {plan}
        </button>
      ) : plan ? (
        <span className="rph-plan" data-testid="plan-state">
          {plan}
        </span>
      ) : null}
      <Link to="/account" className="rph-round" aria-label={member ? "حسابي والإعدادات" : "حسابي والإعدادات: سجّل أو ادخل"} aria-current={accountActive ? "page" : undefined} data-testid="account-mark" data-member={member ? "1" : "0"}>
        <AccountIcon size={20} />
      </Link>
    </div>
  );
}
