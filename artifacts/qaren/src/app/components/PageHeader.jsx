export default function PageHeader({ title, subtitle, children }) {
  return (
    <header className="mb-7 flex flex-wrap items-end justify-between gap-6">
      <div>
        <h1 className="text-[32px] font-black leading-[1.15] text-ink sm:text-[46px]">{title}</h1>
        {subtitle && <p className="mt-2 max-w-[56ch] text-[14px] leading-[1.8] text-ink-soft sm:text-[15px]">{subtitle}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </header>
  );
}