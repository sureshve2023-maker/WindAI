import { useEffect, useMemo, useState } from 'react';
import { ArrowUpDown, Download, Eye, Search, X } from 'lucide-react';
import { StatusBadge } from '../components/StatusBadge';
import { apiFetch, downloadCsv } from '../services/api';

export function HistoryPage() {
  const [records, setRecords] = useState([]);
  const [turbines, setTurbines] = useState([]);
  const [search, setSearch] = useState('');
  const [turbineFilter, setTurbineFilter] = useState('');
  const [sortBy, setSortBy] = useState('created_at');
  const [sortDir, setSortDir] = useState('desc');
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadHistory = async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (turbineFilter) qs.set('turbine_id', turbineFilter);
      if (search.trim()) qs.set('search', search.trim());
      const [hist, tList] = await Promise.all([
        apiFetch(`/predictions/history?${qs.toString()}`),
        apiFetch('/turbines'),
      ]);
      setRecords(hist);
      setTurbines(tList);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadHistory();
  }, [turbineFilter]);

  const sorted = useMemo(() => {
    return [...records].sort((a, b) => {
      const av = a[sortBy];
      const bv = b[sortBy];
      const cmp = av < bv ? -1 : av > bv ? 1 : 0;
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [records, sortBy, sortDir]);

  const toggleSort = (col) => {
    if (sortBy === col) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(col);
      setSortDir('desc');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-slate-900">
            Prediction History
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Searchable audit log of all ML power predictions persisted in SQLite.
          </p>
        </div>

        <button
          type="button"
          onClick={() => downloadCsv('windai-prediction-history.csv', sorted)}
          disabled={sorted.length === 0}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-sm font-medium text-slate-700 disabled:opacity-50"
        >
          <Download className="w-4 h-4" />
          <span>Export CSV</span>
        </button>
      </div>

      {/* Controls */}
      <div className="card-surface p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && loadHistory()}
            placeholder="Search by turbine, source, or status..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg"
          />
        </div>
        <select
          value={turbineFilter}
          onChange={(e) => setTurbineFilter(e.target.value)}
          className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
        >
          <option value="">All Turbines</option>
          {turbines.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={loadHistory}
          className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-medium hover:bg-emerald-700"
        >
          Search
        </button>
      </div>

      {/* Table */}
      <div className="card-surface p-5">
        {loading ? (
          <div className="h-48 bg-slate-50 rounded-lg animate-pulse" />
        ) : sorted.length === 0 ? (
          <p className="text-sm text-slate-500 py-8 text-center">No prediction records found.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-xs uppercase text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="py-2.5 pr-4">
                    <button type="button" onClick={() => toggleSort('created_at')} className="inline-flex items-center gap-1">
                      Date & Time <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-2.5 pr-4">Turbine</th>
                  <th className="py-2.5 pr-4">
                    <button type="button" onClick={() => toggleSort('wind_speed')} className="inline-flex items-center gap-1">
                      Wind Speed <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-2.5 pr-4">
                    <button type="button" onClick={() => toggleSort('predicted_power_kw')} className="inline-flex items-center gap-1">
                      Predicted Power <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-2.5 pr-4">Est. Energy</th>
                  <th className="py-2.5 pr-4">Source</th>
                  <th className="py-2.5 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sorted.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 pr-4 text-xs text-slate-600">
                      {new Date(item.created_at).toLocaleString()}
                    </td>
                    <td className="py-2.5 pr-4 font-medium text-slate-900">{item.turbine_name}</td>
                    <td className="py-2.5 pr-4 text-slate-700">{item.wind_speed} m/s</td>
                    <td className="py-2.5 pr-4 font-semibold text-emerald-700">{item.predicted_power_kw} kW</td>
                    <td className="py-2.5 pr-4 text-slate-700">{item.estimated_energy_kwh} kWh</td>
                    <td className="py-2.5 pr-4">
                      <StatusBadge status={item.data_source} />
                    </td>
                    <td className="py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => setSelected(item)}
                        className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100"
                        aria-label="View details"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Detail Modal */}
      {selected && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">Prediction Record #{selected.id}</h2>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="p-1 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-2.5 rounded-lg bg-slate-50">
                <p className="text-slate-500">Turbine</p>
                <p className="font-semibold text-slate-900">{selected.turbine_name}</p>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-50">
                <p className="text-slate-500">Model</p>
                <p className="font-semibold text-slate-900">{selected.model_name}</p>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-50">
                <p className="text-slate-500">Wind Speed</p>
                <p className="font-semibold text-slate-900">{selected.wind_speed} m/s</p>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-50">
                <p className="text-slate-500">Wind Direction</p>
                <p className="font-semibold text-slate-900">{selected.wind_direction}°</p>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-50">
                <p className="text-slate-500">Temperature</p>
                <p className="font-semibold text-slate-900">{selected.temperature} °C</p>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-50">
                <p className="text-slate-500">Pressure / Humidity</p>
                <p className="font-semibold text-slate-900">
                  {selected.atmospheric_pressure} hPa / {selected.relative_humidity}%
                </p>
              </div>
              <div className="p-2.5 rounded-lg bg-emerald-50">
                <p className="text-emerald-800">Predicted Power</p>
                <p className="font-semibold text-emerald-700">{selected.predicted_power_kw} kW</p>
              </div>
              <div className="p-2.5 rounded-lg bg-emerald-50">
                <p className="text-emerald-800">Est. Energy ({selected.duration_hours}h)</p>
                <p className="font-semibold text-emerald-700">{selected.estimated_energy_kwh} kWh</p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
