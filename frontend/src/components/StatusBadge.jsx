export function StatusBadge({ status }) {
  const styles = {
    Running: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    'Low wind': 'bg-amber-50 text-amber-700 border-amber-200',
    Idle: 'bg-slate-100 text-slate-700 border-slate-200',
    Maintenance: 'bg-rose-50 text-rose-700 border-rose-200',
    Information: 'bg-sky-50 text-sky-700 border-sky-200',
    Warning: 'bg-amber-50 text-amber-700 border-amber-200',
    Critical: 'bg-rose-50 text-rose-700 border-rose-200',
    'open-meteo-live': 'bg-emerald-50 text-emerald-700 border-emerald-200',
    'open-meteo-forecast': 'bg-emerald-50 text-emerald-700 border-emerald-200',
    'manual-input': 'bg-slate-100 text-slate-700 border-slate-200',
    'synthetic-demo': 'bg-amber-50 text-amber-700 border-amber-200',
    'historical-pattern-scenario': 'bg-amber-50 text-amber-700 border-amber-200',
    'historical-pattern-fallback': 'bg-amber-50 text-amber-700 border-amber-200',
  };

  const labels = {
    'open-meteo-live': 'Open-Meteo Live',
    'open-meteo-forecast': 'Open-Meteo Forecast',
    'manual-input': 'Manual Input',
    'synthetic-demo': 'Synthetic Demo',
    'historical-pattern-scenario': 'Historical Scenario',
    'historical-pattern-fallback': 'Historical Fallback',
  };

  const cls = styles[status] || 'bg-slate-100 text-slate-700 border-slate-200';
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${cls}`}>
      {labels[status] || status}
    </span>
  );
}
