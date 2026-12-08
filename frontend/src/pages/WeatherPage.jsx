import { useEffect, useState } from 'react';
import { AlertCircle, CloudSun, Compass, Droplets, Gauge, MapPin, RefreshCw, Send, Thermometer, Wind } from 'lucide-react';
import { StatusBadge } from '../components/StatusBadge';
import { apiFetch } from '../services/api';

const PRESET_LOCATIONS = [
  { label: 'Copenhagen Offshore (55.68, 12.57)', lat: 55.6761, lon: 12.5683 },
  { label: 'North Sea Array (55.47, 8.45)', lat: 55.47, lon: 8.45 },
  { label: 'Aberdeen Upland (57.15, -2.09)', lat: 57.1497, lon: -2.0943 },
  { label: 'Texas Panhandle (35.22, -101.83)', lat: 35.222, lon: -101.8313 },
];

export function WeatherPage() {
  const [latitude, setLatitude] = useState('55.6761');
  const [longitude, setLongitude] = useState('12.5683');
  const [locationLabel, setLocationLabel] = useState('Copenhagen Offshore');
  const [liveData, setLiveData] = useState(null);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Manual fallback state
  const [manual, setManual] = useState({
    wind_speed: '8.5',
    wind_direction: '225',
    temperature: '12.0',
    atmospheric_pressure: '1013.2',
    relative_humidity: '72',
  });
  const [manualSubmitting, setManualSubmitting] = useState(false);
  const [manualSuccess, setManualSuccess] = useState('');

  const fetchWeather = async (lat = latitude, lon = longitude, label = locationLabel) => {
    setLoading(true);
    setError('');
    try {
      const [live, hist] = await Promise.all([
        apiFetch(`/weather/live?latitude=${lat}&longitude=${lon}&location_label=${encodeURIComponent(label)}`),
        apiFetch('/weather/history?limit=15'),
      ]);
      setLiveData(live);
      setHistory(hist);
    } catch (err) {
      setError(err.message || 'Unable to retrieve weather data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchWeather();
  }, []);

  const handlePreset = (e) => {
    const idx = Number(e.target.value);
    if (Number.isNaN(idx)) return;
    const preset = PRESET_LOCATIONS[idx];
    setLatitude(String(preset.lat));
    setLongitude(String(preset.lon));
    setLocationLabel(preset.label.split(' (')[0]);
    fetchWeather(preset.lat, preset.lon, preset.label.split(' (')[0]);
  };

  const handleManualSubmit = async (e) => {
    e.preventDefault();
    setManualSubmitting(true);
    setManualSuccess('');
    setError('');
    try {
      await apiFetch('/weather/manual', {
        method: 'POST',
        body: JSON.stringify({
          latitude: Number(latitude),
          longitude: Number(longitude),
          location_label: locationLabel || 'Manual Entry',
          wind_speed: Number(manual.wind_speed),
          wind_direction: Number(manual.wind_direction),
          temperature: Number(manual.temperature),
          atmospheric_pressure: Number(manual.atmospheric_pressure),
          relative_humidity: Number(manual.relative_humidity),
        }),
      });
      setManualSuccess('Manual weather observation saved to database.');
      const hist = await apiFetch('/weather/history?limit=15');
      setHistory(hist);
    } catch (err) {
      setError(err.message || 'Failed to save manual weather input.');
    } finally {
      setManualSubmitting(false);
    }
  };

  const rec = liveData?.record;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-slate-900">
            Weather Data Monitoring
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Live Open-Meteo meteorological feed with manual fallback and source provenance.
          </p>
        </div>

        <button
          type="button"
          onClick={() => fetchWeather()}
          disabled={loading}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium disabled:opacity-60"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          <span>Fetch Live Weather</span>
        </button>
      </div>

      {/* Location Selector */}
      <div className="card-surface p-5">
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 items-end">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">Preset Site</label>
            <select
              onChange={handlePreset}
              defaultValue="0"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
            >
              {PRESET_LOCATIONS.map((p, idx) => (
                <option key={p.label} value={idx}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">Latitude</label>
            <input
              type="number"
              step="0.0001"
              value={latitude}
              onChange={(e) => setLatitude(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">Longitude</label>
            <input
              type="number"
              step="0.0001"
              value={longitude}
              onChange={(e) => setLongitude(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">Location Label</label>
            <input
              type="text"
              value={locationLabel}
              onChange={(e) => setLocationLabel(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-between gap-3 text-sm text-rose-700">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => fetchWeather()}
            className="px-3 py-1.5 rounded-lg bg-white border border-rose-200 text-xs font-medium hover:bg-rose-100"
          >
            Retry
          </button>
        </div>
      )}

      {liveData && !liveData.api_available && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-sm text-amber-800 flex items-center justify-between gap-3">
          <span>{liveData.message}</span>
          <StatusBadge status={rec?.data_source || 'synthetic-demo'} />
        </div>
      )}

      {/* Current Weather Cards */}
      {rec && (
        <div className="card-surface p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <MapPin className="w-4 h-4 text-emerald-600" />
              <span className="font-semibold text-slate-900">{rec.location_label || 'Selected Coordinates'}</span>
              <span className="text-xs text-slate-500">
                ({rec.latitude.toFixed(2)}, {rec.longitude.toFixed(2)})
              </span>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-xs text-slate-500">
                Latest observation: {new Date(rec.recorded_at).toLocaleString()}
              </span>
              <StatusBadge status={rec.data_source} />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200/70">
              <div className="flex items-center gap-1.5 text-xs text-slate-500 mb-1">
                <Wind className="w-3.5 h-3.5 text-emerald-600" />
                <span>Wind Speed</span>
              </div>
              <p className="text-xl font-semibold text-slate-900">{rec.wind_speed} m/s</p>
            </div>
            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200/70">
              <div className="flex items-center gap-1.5 text-xs text-slate-500 mb-1">
                <Compass className="w-3.5 h-3.5 text-emerald-600" />
                <span>Direction</span>
              </div>
              <p className="text-xl font-semibold text-slate-900">{rec.wind_direction}°</p>
            </div>
            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200/70">
              <div className="flex items-center gap-1.5 text-xs text-slate-500 mb-1">
                <Thermometer className="w-3.5 h-3.5 text-sky-600" />
                <span>Temperature</span>
              </div>
              <p className="text-xl font-semibold text-slate-900">{rec.temperature} °C</p>
            </div>
            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200/70">
              <div className="flex items-center gap-1.5 text-xs text-slate-500 mb-1">
                <Gauge className="w-3.5 h-3.5 text-slate-600" />
                <span>Pressure</span>
              </div>
              <p className="text-xl font-semibold text-slate-900">{rec.atmospheric_pressure} hPa</p>
            </div>
            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200/70">
              <div className="flex items-center gap-1.5 text-xs text-slate-500 mb-1">
                <Droplets className="w-3.5 h-3.5 text-sky-600" />
                <span>Humidity</span>
              </div>
              <p className="text-xl font-semibold text-slate-900">{rec.relative_humidity}%</p>
            </div>
          </div>
        </div>
      )}

      {/* Manual Input Fallback + History */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="card-surface p-5">
          <div className="flex items-center gap-2 mb-1">
            <CloudSun className="w-4 h-4 text-emerald-600" />
            <h2 className="text-base font-semibold text-slate-900">Manual Weather Input</h2>
          </div>
          <p className="text-xs text-slate-500 mb-4">
            Use when Open-Meteo API is offline or to log custom site measurements.
          </p>

          {manualSuccess && (
            <div className="mb-3 p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-700">
              {manualSuccess}
            </div>
          )}

          <form onSubmit={handleManualSubmit} className="space-y-3">
            {[
              { key: 'wind_speed', label: 'Wind Speed (m/s)', min: 0, max: 60, step: 0.1 },
              { key: 'wind_direction', label: 'Wind Direction (0–360°)', min: 0, max: 360, step: 1 },
              { key: 'temperature', label: 'Temperature (°C)', min: -50, max: 60, step: 0.1 },
              { key: 'atmospheric_pressure', label: 'Pressure (hPa)', min: 850, max: 1100, step: 0.1 },
              { key: 'relative_humidity', label: 'Relative Humidity (%)', min: 0, max: 100, step: 1 },
            ].map((field) => (
              <div key={field.key}>
                <label className="block text-xs font-medium text-slate-700 mb-1">{field.label}</label>
                <input
                  type="number"
                  min={field.min}
                  max={field.max}
                  step={field.step}
                  value={manual[field.key]}
                  onChange={(e) => setManual({ ...manual, [field.key]: e.target.value })}
                  className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-lg"
                  required
                />
              </div>
            ))}
            <button
              type="submit"
              disabled={manualSubmitting}
              className="w-full py-2 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium flex items-center justify-center gap-2"
            >
              <Send className="w-4 h-4" />
              <span>{manualSubmitting ? 'Saving...' : 'Save Manual Record'}</span>
            </button>
          </form>
        </div>

        <div className="card-surface p-5 lg:col-span-2">
          <h2 className="text-base font-semibold text-slate-900 mb-3">Stored Weather Observations</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-xs uppercase text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="py-2 pr-3">Timestamp</th>
                  <th className="py-2 pr-3">Location</th>
                  <th className="py-2 pr-3">Wind</th>
                  <th className="py-2 pr-3">Temp</th>
                  <th className="py-2 pr-3">Pressure</th>
                  <th className="py-2">Source</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {history.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50/60">
                    <td className="py-2 pr-3 text-xs text-slate-600">
                      {new Date(row.recorded_at).toLocaleString()}
                    </td>
                    <td className="py-2 pr-3 text-slate-800">{row.location_label || 'Site'}</td>
                    <td className="py-2 pr-3 font-medium text-slate-900">
                      {row.wind_speed} m/s ({row.wind_direction}°)
                    </td>
                    <td className="py-2 pr-3 text-slate-600">{row.temperature} °C</td>
                    <td className="py-2 pr-3 text-slate-600">{row.atmospheric_pressure} hPa</td>
                    <td className="py-2">
                      <StatusBadge status={row.data_source} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
