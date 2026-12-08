import { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BatteryCharging,
  Droplets,
  Gauge,
  RefreshCw,
  Thermometer,
  Wind,
  Zap,
} from 'lucide-react';
import {
  Area,
  AreaChart,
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
import { StatusBadge } from '../components/StatusBadge';
import { apiFetch } from '../services/api';

export function DashboardPage() {
  const [data, setData] = useState(null);
  const [turbines, setTurbines] = useState([]);
  const [selectedTurbineId, setSelectedTurbineId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDashboard = async (turbineId = selectedTurbineId) => {
    setLoading(true);
    setError('');
    try {
      const qs = turbineId ? `?turbine_id=${turbineId}` : '';
      const [overview, turbineList] = await Promise.all([
        apiFetch(`/dashboard/overview${qs}`),
        apiFetch('/turbines'),
      ]);
      setData(overview);
      setTurbines(turbineList);
    } catch (err) {
      setError(err.message || 'Failed to load dashboard data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard('');
  }, []);

  const handleTurbineChange = (e) => {
    const val = e.target.value;
    setSelectedTurbineId(val);
    loadDashboard(val);
  };

  if (loading && !data) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-8 w-64 bg-slate-200 rounded" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[...Array(8)].map((_, i) => (
            <div key={i} className="h-28 bg-white border border-slate-200 rounded-xl" />
          ))}
        </div>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="card-surface p-6 text-center space-y-3">
        <AlertTriangle className="w-8 h-8 text-amber-500 mx-auto" />
        <p className="text-sm text-slate-700">{error}</p>
        <button
          type="button"
          onClick={() => loadDashboard()}
          className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-medium hover:bg-emerald-700"
        >
          Retry
        </button>
      </div>
    );
  }

  const weather = data?.current_weather || {};
  const power = data?.power_summary || {};
  const metrics = data?.model_metrics || {};

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-slate-900">
            Operations Overview
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Real-time meteorological context, Random Forest power estimates, and turbine readiness.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <select
            value={selectedTurbineId}
            onChange={handleTurbineChange}
            className="px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
          >
            <option value="">Default Turbine</option>
            {turbines.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} ({t.rated_power_kw} kW)
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => loadDashboard()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium bg-white border border-slate-200 rounded-lg hover:bg-slate-50 text-slate-700"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          title="Wind Speed"
          value={weather.wind_speed ?? '—'}
          unit="m/s"
          subtitle={`Direction ${weather.wind_direction ?? 0}°`}
          icon={Wind}
          badge={<StatusBadge status={weather.data_source} />}
        />
        <KpiCard
          title="Predicted Power"
          value={power.predicted_power_kw?.toLocaleString() ?? '—'}
          unit="kW"
          subtitle={`${power.turbine_name || 'Reference'} (${power.rated_power_kw || 2000} kW rated)`}
          icon={Zap}
        />
        <KpiCard
          title="Est. 24h Energy"
          value={power.estimated_energy_kwh?.toLocaleString() ?? '—'}
          unit="kWh"
          subtitle="At current predicted output"
          icon={BatteryCharging}
        />
        <KpiCard
          title="Turbine Status"
          value={power.operational_status || 'Idle'}
          subtitle={power.status_reason}
          icon={Activity}
          badge={<StatusBadge status={power.operational_status} />}
        />
        <KpiCard
          title="Temperature"
          value={weather.temperature ?? '—'}
          unit="°C"
          subtitle={weather.location_label}
          icon={Thermometer}
          accent="sky"
        />
        <KpiCard
          title="Pressure"
          value={weather.atmospheric_pressure ?? '—'}
          unit="hPa"
          subtitle="Surface atmospheric pressure"
          icon={Gauge}
          accent="slate"
        />
        <KpiCard
          title="Relative Humidity"
          value={weather.relative_humidity ?? '—'}
          unit="%"
          subtitle="Moisture density factor"
          icon={Droplets}
          accent="sky"
        />
        <KpiCard
          title="Model Accuracy (R²)"
          value={metrics.r2_score !== undefined ? (metrics.r2_score * 100).toFixed(1) : '—'}
          unit="%"
          subtitle={`MAE: ${metrics.mae ?? '—'} kW · RMSE: ${metrics.rmse ?? '—'} kW`}
          icon={Activity}
        />
      </div>

      {/* Charts Row 1 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card-surface p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Wind Speed History</h2>
              <p className="text-xs text-slate-500">Recent stored meteorological observations (m/s)</p>
            </div>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data?.wind_speed_history || []}>
                <defs>
                  <linearGradient id="windGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#059669" stopOpacity={0.2} />
                    <stop offset="95%" stopColor="#059669" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="time" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} unit=" m/s" />
                <Tooltip />
                <Area
                  type="monotone"
                  dataKey="wind_speed"
                  name="Wind Speed (m/s)"
                  stroke="#059669"
                  strokeWidth={2}
                  fill="url(#windGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card-surface p-5">
          <div className="mb-4">
            <h2 className="text-base font-semibold text-slate-900">Actual vs. Predicted Power</h2>
            <p className="text-xs text-slate-500">
              Random Forest validation on cleaned dataset ({metrics.dataset_source || 'dataset'})
            </p>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data?.actual_vs_predicted || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="wind_speed" tick={{ fontSize: 11, fill: '#64748B' }} unit=" m/s" />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Line
                  type="monotone"
                  dataKey="actual_power_kw"
                  name="Actual (kW)"
                  stroke="#0F172A"
                  strokeWidth={2}
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="predicted_power_kw"
                  name="Predicted (kW)"
                  stroke="#059669"
                  strokeWidth={2}
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Charts Row 2 + Recommendations */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="card-surface p-5 lg:col-span-2">
          <div className="mb-4">
            <h2 className="text-base font-semibold text-slate-900">Daily Predicted Energy Production</h2>
            <p className="text-xs text-slate-500">Aggregated from SQLite prediction records (kWh)</p>
          </div>
          {data?.daily_production?.length > 0 ? (
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.daily_production}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748B' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                  <Tooltip />
                  <Bar dataKey="energy_kwh" name="Energy (kWh)" fill="#059669" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-60 flex items-center justify-center text-sm text-slate-500 bg-slate-50 rounded-lg border border-dashed border-slate-200">
              Run predictions in the Power Calculator to populate daily production trends.
            </div>
          )}
        </div>

        <div className="card-surface p-5 flex flex-col">
          <h2 className="text-base font-semibold text-slate-900 mb-1">Energy Recommendations</h2>
          <p className="text-xs text-slate-500 mb-4">Rule-based advisories from current conditions</p>
          <div className="space-y-3 flex-1">
            {(data?.recommendations || []).map((rec) => (
              <div key={rec.rule_code} className="p-3 rounded-lg border border-slate-200 bg-slate-50/70 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-800">{rec.title}</span>
                  <StatusBadge status={rec.severity} />
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">{rec.message}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Recent Prediction History */}
      <div className="card-surface p-5">
        <h2 className="text-base font-semibold text-slate-900 mb-3">Recent Prediction History</h2>
        {data?.recent_predictions?.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-xs uppercase text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="py-2.5 pr-4">Timestamp</th>
                  <th className="py-2.5 pr-4">Turbine</th>
                  <th className="py-2.5 pr-4">Wind Speed</th>
                  <th className="py-2.5 pr-4">Predicted Power</th>
                  <th className="py-2.5 pr-4">Est. Energy</th>
                  <th className="py-2.5">Source</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.recent_predictions.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/60">
                    <td className="py-2.5 pr-4 text-slate-600">
                      {new Date(item.created_at).toLocaleString()}
                    </td>
                    <td className="py-2.5 pr-4 font-medium text-slate-800">{item.turbine_name}</td>
                    <td className="py-2.5 pr-4 text-slate-600">{item.wind_speed} m/s</td>
                    <td className="py-2.5 pr-4 font-semibold text-emerald-700">
                      {item.predicted_power_kw} kW
                    </td>
                    <td className="py-2.5 pr-4 text-slate-600">{item.estimated_energy_kwh} kWh</td>
                    <td className="py-2.5">
                      <StatusBadge status={item.data_source} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-slate-500">No predictions stored yet. Visit the Power Calculator to run your first prediction.</p>
        )}
      </div>
    </div>
  );
}
