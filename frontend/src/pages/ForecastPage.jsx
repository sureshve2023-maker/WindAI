import { useEffect, useState } from 'react';
import { CalendarClock, Info, RefreshCw } from 'lucide-react';
import {
  Area,
  AreaChart,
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
import { StatusBadge } from '../components/StatusBadge';
import { apiFetch } from '../services/api';

export function ForecastPage() {
  const [horizon, setHorizon] = useState('24h');
  const [turbines, setTurbines] = useState([]);
  const [turbineId, setTurbineId] = useState('');
  const [forecast, setForecast] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadForecast = async (h = horizon, tId = turbineId) => {
    setLoading(true);
    setError('');
    try {
      const qs = new URLSearchParams({ horizon: h });
      if (tId) qs.set('turbine_id', tId);
      const data = await apiFetch(`/predictions/forecast?${qs.toString()}`);
      setForecast(data);
    } catch (err) {
      setError(err.message || 'Failed to load forecast.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    apiFetch('/turbines').then(setTurbines).catch(() => {});
    loadForecast('24h', '');
  }, []);

  const handleHorizon = (h) => {
    setHorizon(h);
    loadForecast(h, turbineId);
  };

  const handleTurbine = (e) => {
    const val = e.target.value;
    setTurbineId(val);
    loadForecast(horizon, val);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-slate-900">
            Future Power Forecasting
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Multi-horizon ML power projections with explicit uncertainty bounds and data provenance.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1">
            {[
              { id: '24h', label: '24 Hours' },
              { id: '7d', label: '7 Days' },
              { id: '30d', label: '30 Days' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleHorizon(tab.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                  horizon === tab.id ? 'bg-emerald-600 text-white' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <select
            value={turbineId}
            onChange={handleTurbine}
            className="px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
          >
            <option value="">Reference 2.0 MW Turbine</option>
            {turbines.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => loadForecast()}
            className="p-2 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-slate-700"
            aria-label="Refresh forecast"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-700">{error}</div>
      )}

      {forecast && (
        <>
          <div className="p-4 rounded-xl bg-slate-100/80 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 text-xs text-slate-700">
              <Info className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>{forecast.uncertainty_note}</span>
            </div>
            <StatusBadge status={forecast.data_source} />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <KpiCard
              title="Total Est. Energy"
              value={forecast.total_estimated_energy_kwh.toLocaleString()}
              unit="kWh"
              subtitle={`Horizon: ${forecast.horizon.toUpperCase()}`}
              icon={CalendarClock}
            />
            <KpiCard
              title="Average Power"
              value={forecast.average_power_kw.toLocaleString()}
              unit="kW"
              subtitle={forecast.turbine_name}
            />
            <KpiCard
              title="Max Expected Output"
              value={forecast.max_expected_kw.toLocaleString()}
              unit="kW"
              subtitle="Upper confidence bound"
            />
            <KpiCard
              title="Min Expected Output"
              value={forecast.min_expected_kw.toLocaleString()}
              unit="kW"
              subtitle="Lower confidence bound"
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="card-surface p-5">
              <h2 className="text-base font-semibold text-slate-900 mb-1">Predicted Power & Uncertainty Band</h2>
              <p className="text-xs text-slate-500 mb-4">Expected output (kW) with min/max envelope</p>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={forecast.points}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Area
                      type="monotone"
                      dataKey="max_expected_kw"
                      name="Max Bound (kW)"
                      stroke="#A7F3D0"
                      fill="#D1FAE5"
                      fillOpacity={0.4}
                    />
                    <Area
                      type="monotone"
                      dataKey="predicted_power_kw"
                      name="Predicted Power (kW)"
                      stroke="#059669"
                      strokeWidth={2}
                      fill="#10B981"
                      fillOpacity={0.18}
                    />
                    <Line
                      type="monotone"
                      dataKey="min_expected_kw"
                      name="Min Bound (kW)"
                      stroke="#64748B"
                      strokeDasharray="4 4"
                      dot={false}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="card-surface p-5">
              <h2 className="text-base font-semibold text-slate-900 mb-1">Forecasted Wind Speed</h2>
              <p className="text-xs text-slate-500 mb-4">Input wind speed trajectory (m/s)</p>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={forecast.points}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748B' }} unit=" m/s" />
                    <Tooltip />
                    <Line
                      type="monotone"
                      dataKey="wind_speed"
                      name="Wind Speed (m/s)"
                      stroke="#0F172A"
                      strokeWidth={2}
                      dot={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
