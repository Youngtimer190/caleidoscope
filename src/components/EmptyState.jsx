export default function EmptyState({ icon, title, subtitle, action }) {
  return (
    <div className="animate-fade-in flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300/80 px-5 py-10 text-center dark:border-white/15 sm:px-6 sm:py-14">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-navy-500/15 to-navy-600/10 text-navy-500 dark:text-navy-300 sm:h-16 sm:w-16">
        {icon}
      </div>
      <h3 className="mt-4 text-base font-bold text-slate-800 dark:text-slate-100">{title}</h3>
      {subtitle && <p className="mt-1 max-w-sm text-sm text-slate-500 dark:text-slate-400">{subtitle}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}