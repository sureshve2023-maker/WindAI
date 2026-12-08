import { useEffect, useState } from 'react';
import { AlertCircle, Calculator, CheckCircle2, RotateCcw, Sparkles, Zap } from 'lucide-react';
import { StatusBadge } from '../components/StatusBadge';
import { apiFetch } from '../services/api';

const INITIAL_FORM = {
  wind_speed: '9.4',
  wind_direction: '235',
  temperature: '11.5',
  atmospheric_pressure: '1013.2',
  relative_humidity: '72',
  duration_hours: '6',
  turbine_id: '',
};

export function CalculatorPage() {
  const [form, setForm] = useState(INITIAL_FORM);
  const [turbines, setTurbines] = useState([]);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    apiFetch('/turbines')
      .then((list) => {
        setTurbines(list);
        if (list.length > 0) {
          setForm((prev) => ({ ...prev, turbine_id: String(list[0].id) }));
        }
      })
      .catch(() => {});
  }, []);

  const validate = () => {
    const ws = Number(form.wind_speed);
    const wd = Number(form.wind_direction);
    const temp = Number(form.temperature);
    const press = Number(form.atmospheric_pressure);
    const hum = Number(form.relative_humidity);
    const dur = Number(form.duration_hours);

    if (Number.isNaN(ws) || ws < 0 || ws > 60) return 'Wind speed must be between 0 and 60 m/s.';
    if (Number.isNaN(wd) || wd < 0 || wd > 360) return 'Wind direction must be between 0 and 360 degrees.';
    if (Number.isNaN(temp) || temp < -50 || temp > 60) return 'Temperature must be between -50 and 60 °C.';
    if (Number.isNaN(press) || press < 850 || press > 1100) return 'Pressure must be between 850 and 1100 hPa.';
    if (Number.isNaN(hum) || hum < 0 || hum > 100) return 'Humidity must be between 0 and 100%.';
    if (Number.isNaN(dur) || dur <= 0 || dur > 720) return 'Duration must be between 0.1 and 720 hours.';
    return '';
  };

  const handlePredict = async (e) => {
    e.preventDefault();
    const validationErr = validate();
    if (validationErr) {
      setError(validationErr);
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      const payload = {
        wind_speed: Number(form.wind_speed),
        wind_direction: Number(form.wind_direction),
        temperature: Number(form.temperature),
        atmospheric_pressure: Number(form.atmospheric_pressure),
        relative_humidity: Number(form.relative_humidity),
        duration_hours: Number(form.duration_hours),
        turbine_id: form.turbine_id ? Number(form.turbine_id) : null,
        data_source: 'manual-input',
      };
      const res = await apiFetch('/predictions/predict', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setResult(res);
    } catch (err) {
      setError(err.message || 'Prediction request failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReset = () => {
    setForm({
      ...INITIAL_FORM,
      turbine_id: turbines[0] ? String(turbines[0].id) : '',
    });
    setResult(null);
    setError('');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-slate-900">
          Wind Power Calculator
        </h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Run the persisted Random Forest regression model on custom meteorological parameters and store the result.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Input Form */}
        <div className="card-surface p-6 lg:col-span-5">
          <div className="flex items-center gap-2 mb-4">
            <Calculator className="w-4 h-4 text-emerald-600" />
            <h2 className="text-base font-semibold text-slate-900">Meteorological Inputs</h2>
          </div>

          {error && (
            <div className="mb-4 p-3 rounded-lg bg-rose-50 border border-rose-200 flex items-start gap-2 text-sm text-rose-700">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handlePredict} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Target Turbine</label>
              <select
                value={form.turbine_id}
                onChange={(e) => setForm({ ...form, turbine_id: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="">Reference 2.0 MW Turbine</option>
                {turbines.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.rated_power_kw} kW)
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Wind Speed (m/s)</label>
                <input
                  type="number"
                  step="0.1"
                  value={form.wind_speed}
                  onChange={(e) => setForm({ ...form, wind_speed: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Wind Direction (°)</label>
                <input
                  type="number"
                  step="1"
                  value={form.wind_direction}
                  onChange={(e) => setForm({ ...form, wind_direction: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Temperature (°C)</label>
                <input
                  type="number"
                  step="0.1"
                  value={form.temperature}
                  onChange={(e) => setForm({ ...form, temperature: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Pressure (hPa)</label>
                <input
                  type="number"
                  step="0.1"
                  value={form.atmospheric_pressure}
                  onChange={(e) => setForm({ ...form, atmospheric_pressure: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Relative Humidity (%)</label>
                <input
                  type="number"
                  step="1"
                  value={form.relative_humidity}
                  onChange={(e) => setForm({ ...form, relative_humidity: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Duration (hours)</label>
                <input
                  type="number"
                  step="0.5"
                  value={form.duration_hours}
                  onChange={(e) => setForm({ ...form, duration_hours: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
            </div>

            <div className="flex items-center gap-3 pt-2">
              <button
                type="submit"
                disabled={submitting}
                className="flex-1 py-2.5 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium flex items-center justify-center gap-2 disabled:opacity-60"
              >
                <Sparkles className="w-4 h-4" />
                <span>{submitting ? 'Predicting...' : 'Predict Power'}</span>
              </button>
              <button
                type="button"
                onClick={handleReset}
                className="py-2.5 px-4 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-sm font-medium flex items-center gap-1.5"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Reset</span>
              </button>
            </div>
          </form>
        </div>

        {/* Result Card */}
        <div className="lg:col-span-7 space-y-6">
          {result ? (
            <div className="card-surface p-6 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">ML Prediction Result</h2>
                    <p className="text-xs text-slate-500">
                      Saved to SQLite (#{result.id}) · Model: {result.model_name}
                    </p>
                  </div>
                </div>
                <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                  {result.turbine_name}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="p-4 rounded-xl bg-emerald-50/60 border border-emerald-200/70">
                  <p className="text-xs font-medium text-emerald-800 uppercase tracking-wider">Predicted Power</p>
                  <div className="mt-1 flex items-baseline gap-1">
                    <span className="text-3xl font-semibold text-slate-900">
                      {result.predicted_power_kw.toLocaleString()}
                    </span>
                    <span className="text-sm font-medium text-slate-600">kW</span>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                  <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">
                    Est. Energy ({result.duration_hours}h)
                  </p>
                  <div className="mt-1 flex items-baseline gap-1">
                    <span className="text-3xl font-semibold text-slate-900">
                      {result.estimated_energy_kwh.toLocaleString()}
                    </span>
                    <span className="text-sm font-medium text-slate-600">kWh</span>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                  <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">Capacity Factor</p>
                  <div className="mt-1 flex items-baseline gap-1">
                    <span className="text-3xl font-semibold text-slate-900">
                      {result.capacity_factor_pct ?? '—'}
                    </span>
                    <span className="text-sm font-medium text-slate-600">%</span>
                  </div>
                </div>
              </div>

              <div>
                <h3 className="text-sm font-semibold text-slate-900 mb-2.5">
                  Intelligent Energy Recommendations
                </h3>
                <div className="space-y-2.5">
                  {result.recommendations.map((rec) => (
                    <div
                      key={rec.rule_code}
                      className="p-3 rounded-lg border border-slate-200 bg-slate-50/70 flex items-start justify-between gap-3"
                    >
                      <div>
                        <p className="text-xs font-semibold text-slate-800">{rec.title}</p>
                        <p className="text-xs text-slate-600 mt-0.5">{rec.message}</p>
                      </div>
                      <StatusBadge status={rec.severity} />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="card-surface p-10 text-center flex flex-col items-center justify-center h-full min-h-[340px]">
              <div className="w-12 h-12 rounded-full bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600 mb-3">
                <Zap className="w-6 h-6" />
              </div>
              <h2 className="text-base font-semibold text-slate-900">Ready to Predict</h2>
              <p className="text-sm text-slate-500 max-w-sm mt-1">
                Enter meteorological values on the left and click <strong>Predict Power</strong> to run the trained
                Random Forest model.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
