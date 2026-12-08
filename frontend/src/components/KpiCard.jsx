export function KpiCard({ title, value, unit, subtitle, icon: Icon, accent = 'emerald', badge }) {
  const iconColors = {
    emerald: 'bg-emerald-50 text-emerald-600 border-emerald-100',
    slate: 'bg-slate-100 text-slate-700 border-slate-200',
    amber: 'bg-amber-50 text-amber-600 border-amber-100',
    sky: 'bg-sky-50 text-sky-600 border-sky-100',
  };

  return (
    <div className="card-surface card-surface-hover p-5 flex flex-col justify-between gap-3">
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-medium uppercase tracking-wider text-slate-500">{title}</span>
        {Icon && (
          <div className={`p-2 rounded-lg border ${iconColors[accent] || iconColors.emerald}`}>
            <Icon className="w-4 h-4" />
          </div>
        )}
      </div>
      <div>
        <div className="flex items-baseline gap-1.5">
          <span className="text-2xl font-semibold tracking-tight text-slate-900">{value}</span>
          {unit && <span className="text-sm font-medium text-slate-500">{unit}</span>}
        </div>
        {(subtitle || badge) && (
          <div className="mt-1.5 flex items-center justify-between gap-2">
            {subtitle && <p className="text-xs text-slate-500 truncate">{subtitle}</p>}
            {badge}
          </div>
        )}
      </div>
    </div>
  );
}
