import { useEffect, useState } from 'react';
import { BarChart3, Download, Filter } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { KpiCard } from '../components/KpiCard';
import { apiFetch, downloadCsv } from '../services/api';

export function AnalyticsPage() {
  const [summary, setSummary] = useState(null);
  const [modelMetrics, setModelMetrics] = useState([]);
  const [turbines, setTurbines] = useState([]);
  const [filters, setFilters] = useState({ turbine_id: '', start_date: '', end_date: '' });
  const [granularity, setGranularity] = useState('daily');
  const [loading, setLoading] = useState(true);

  const loadAnalytics = async (f = filters) => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (f.turbine_id) qs.set('turbine_id', f.turbine_id);
      if (f.start_date) qs.set('start_date', f.start_date);
      if (f.end_date) qs.set('end_date', f.end_date);
      const [sum, metrics, tList] = await Promise.all([
        apiFetch(`/analytics/summary?${qs.toString()}`),
        apiFetch('/predictions/model/metrics'),
        apiFetch('/turbines'),
      ]);
      setSummary(sum);
      setModelMetrics(metrics);
      setTurbines(tList);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAnalytics();
  }, []);

  const activeSeries =
    granularity === 'daily'
      ? summary?.daily_production || []
      : granularity === 'weekly'
      ? summary?.weekly_production || []
      : summary?.monthly_production || [];

  const primaryModel = modelMetrics.find((m) => m.is_primary);
  const featureData = primaryModel
    ? Object.entries(primaryModel.feature_importances || {}).map(([name, val]) => ({
        feature: name,
        importance: Number((val * 100).toFixed(2)),
      }))
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-slate-900">
            Energy & Model Analytics
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Aggregated generation performance, regression model evaluation, and CSV exports.
          </p>
        </div>

        <button
          type="button"
          onClick={() => downloadCsv(`windai-analytics-${granularity}.csv`, activeSeries)}
          disabled={activeSeries.length === 0}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-sm font-medium text-slate-700 disabled:opacity-50"
        >
          <Download className="w-4 h-4" />
          <span>Export CSV</span>
        </button>
      </div>

      {/* Filters */}
      <div className="card-surface p-4 flex flex-wrap items-end gap-3">
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">Turbine</label>
          <select
            value={filters.turbine_id}
            onChange={(e) => setFilters({ ...filters, turbine_id: e.target.value })}
            className="px-3 py-1.5 text-sm border border-slate-200 rounded-lg bg-white"
          >
            <option value="">All Turbines</option>
            {turbines.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">From Date</label>
          <input
            type="date"
            value={filters.start_date}
            onChange={(e) => setFilters({ ...filters, start_date: e.target.value })}
            className="px-3 py-1.5 text-sm border border-slate-200 rounded-lg"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">To Date</label>
          <input
            type="date"
            value={filters.end_date}
            onChange={(e) => setFilters({ ...filters, end_date: e.target.value })}
            className="px-3 py-1.5 text-sm border border-slate-200 rounded-lg"
          />
        </div>
        <button
          type="button"
          onClick={() => loadAnalytics(filters)}
          className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-emerald-600 text-white text-sm font-medium hover:bg-emerald-700"
        >
          <Filter className="w-3.5 h-3.5" />
          <span>Apply Filters</span>
        </button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          title="Total Predicted Energy"
          value={(summary?.total_predicted_energy_kwh ?? 0).toLocaleString()}
          unit="kWh"
          icon={BarChart3}
        />
        <KpiCard
          title="Average Power"
          value={(summary?.average_power_kw ?? 0).toLocaleString()}
          unit="kW"
        />
        <KpiCard
          title="Highest Power"
          value={(summary?.highest_power_kw ?? 0).toLocaleString()}
          unit="kW"
        />
        <KpiCard
          title="Total Predictions"
          value={summary?.total_predictions ?? 0}
          subtitle="Stored SQLite records"
        />
      </div>

      {/* Production Trend */}
      <div className="card-surface p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Production Trends</h2>
            <p className="text-xs text-slate-500">Aggregated predicted energy (kWh) and average power (kW)</p>
          </div>
          <div className="inline-flex rounded-lg border border-slate-200 p-1 bg-slate-50">
            {['daily', 'weekly', 'monthly'].map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setGranularity(g)}
                className={`px-3 py-1 rounded-md text-xs font-medium capitalize ${
                  granularity === g ? 'bg-white shadow-sm text-slate-900' : 'text-slate-600'
                }`}
              >
                {g}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="h-64 bg-slate-50 rounded-lg animate-pulse" />
        ) : activeSeries.length > 0 ? (
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={activeSeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="period" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip />
                <Legend />
                <Line type="monotone" dataKey="energy_kwh" name="Energy (kWh)" stroke="#059669" strokeWidth={2} />
                <Line type="monotone" dataKey="avg_power_kw" name="Avg Power (kW)" stroke="#0F172A" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="h-60 flex items-center justify-center text-sm text-slate-500 bg-slate-50 rounded-lg border border-dashed border-slate-200">
            No prediction records match the selected filters.
          </div>
        )}
      </div>

      {/* Model Comparison & Feature Importances */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card-surface p-5">
          <h2 className="text-base font-semibold text-slate-900 mb-1">Model Evaluation Comparison</h2>
          <p className="text-xs text-slate-500 mb-4">
            Honest test-set metrics comparing Random Forest against Linear Regression baseline.
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-xs uppercase text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="py-2 pr-3">Model</th>
                  <th className="py-2 pr-3">MAE (kW)</th>
                  <th className="py-2 pr-3">RMSE (kW)</th>
                  <th className="py-2">R² Score</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {modelMetrics.map((m) => (
                  <tr key={m.id}>
                    <td className="py-2.5 pr-3 font-medium text-slate-900">
                      {m.model_name}
                      {m.is_primary && (
                        <span className="ml-2 text-[10px] px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                          Primary
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 pr-3 text-slate-700">{m.mae.toFixed(2)}</td>
                    <td className="py-2.5 pr-3 text-slate-700">{m.rmse.toFixed(2)}</td>
                    <td className="py-2.5 font-semibold text-emerald-700">{m.r2_score.toFixed(4)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card-surface p-5">
          <h2 className="text-base font-semibold text-slate-900 mb-1">Feature Importances (%)</h2>
          <p className="text-xs text-slate-500 mb-4">Contribution of engineered aerodynamic features</p>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={featureData} layout="vertical" margin={{ left: 30 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis type="number" tick={{ fontSize: 11, fill: '#64748B' }} unit="%" />
                <YAxis type="category" dataKey="feature" width={135} tick={{ fontSize: 10, fill: '#475569' }} />
                <Tooltip />
                <Bar dataKey="importance" name="Importance (%)" fill="#059669" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}
