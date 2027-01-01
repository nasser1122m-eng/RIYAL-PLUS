export default function PageHeader({ title, subtitle, children }) {
  return (
    // 1 Jan 2027, 20:58 («apply the design to all pages»): the page's name in the size «خطتي» is written in.
    <header className="mb-4 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div>
        <h1 className="rp-h1 text-ink">{title}</h1>
        {subtitle && <p className="mt-1 max-w-[56ch] text-[15px] leading-[1.8] text-ink-soft">{subtitle}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </header>
  );
}