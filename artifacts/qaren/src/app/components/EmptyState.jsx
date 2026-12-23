import { Landmark } from "lucide-react";

// `heading` is "h1" where this is the whole page (the not-found page), so the page still has its one heading.
export default function EmptyState({ title, body, action, icon: Icon = Landmark, heading: Heading = "h2" }) {
  return (
    <div className="flex flex-col items-center rounded-[30px] border border-dashed border-[#f3b8a6] bg-white px-6 py-14 text-center">
      <span className="grid h-[60px] w-[60px] place-items-center rounded-[20px] bg-brand-soft">
        <Icon className="h-7 w-7 text-brand" />
      </span>
      <Heading className="mt-4 text-[20px] font-black tracking-tight text-ink">{title}</Heading>
      <p className="mt-1.5 max-w-[44ch] text-[13px] leading-[1.8] text-ink-soft">{body}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}