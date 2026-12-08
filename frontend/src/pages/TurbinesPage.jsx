import { useEffect, useState } from 'react';
import { Edit2, MapPin, Plus, Trash2, Wind, Wrench, X } from 'lucide-react';
import { StatusBadge } from '../components/StatusBadge';
import { apiFetch } from '../services/api';

const EMPTY_TURBINE = {
  name: '',
  location_name: '',
  latitude: '55.6761',
  longitude: '12.5683',
  rated_power_kw: '2000',
  cut_in_speed_ms: '3.0',
  rated_speed_ms: '12.5',
  cut_out_speed_ms: '25.0',
  status_override: '',
  notes: '',
};

export function TurbinesPage() {
  const [turbines, setTurbines] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_TURBINE);
  const [saving, setSaving] = useState(false);

  const loadTurbines = async () => {
    setLoading(true);
    setError('');
    try {
      const list = await apiFetch('/turbines');
      setTurbines(list);
    } catch (err) {
      setError(err.message || 'Failed to load turbines.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTurbines();
  }, []);

  const openCreate = () => {
    setEditingId(null);
    setForm(EMPTY_TURBINE);
    setModalOpen(true);
  };

  const openEdit = (t) => {
    setEditingId(t.id);
    setForm({
      name: t.name,
      location_name: t.location_name,
      latitude: String(t.latitude),
      longitude: String(t.longitude),
      rated_power_kw: String(t.rated_power_kw),
      cut_in_speed_ms: String(t.cut_in_speed_ms),
      rated_speed_ms: String(t.rated_speed_ms),
      cut_out_speed_ms: String(t.cut_out_speed_ms),
      status_override: t.status_override || '',
      notes: t.notes || '',
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const payload = {
        name: form.name.trim(),
        location_name: form.location_name.trim(),
        latitude: Number(form.latitude),
        longitude: Number(form.longitude),
        rated_power_kw: Number(form.rated_power_kw),
        cut_in_speed_ms: Number(form.cut_in_speed_ms),
        rated_speed_ms: Number(form.rated_speed_ms),
        cut_out_speed_ms: Number(form.cut_out_speed_ms),
        status_override: form.status_override || null,
        notes: form.notes.trim() || null,
      };
      if (editingId) {
        await apiFetch(`/turbines/${editingId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      } else {
        await apiFetch('/turbines', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
      setModalOpen(false);
      await loadTurbines();
    } catch (err) {
      setError(err.message || 'Failed to save turbine.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (t) => {
    if (!window.confirm(`Delete turbine "${t.name}"?`)) return;
    try {
      await apiFetch(`/turbines/${t.id}`, { method: 'DELETE' });
      await loadTurbines();
    } catch (err) {
      setError(err.message || 'Failed to delete turbine.');
    }
  };

  const toggleMaintenance = async (t) => {
    const nextOverride = t.status_override === 'Maintenance' ? null : 'Maintenance';
    try {
      await apiFetch(`/turbines/${t.id}`, {
        method: 'PUT',
        body: JSON.stringify({ status_override: nextOverride }),
      });
      await loadTurbines();
    } catch (err) {
      setError(err.message || 'Failed to update turbine status.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-slate-900">
            Wind Turbine Management
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Configure turbine capacities, operating envelopes, and rule-based simulated status.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium"
        >
          <Plus className="w-4 h-4" />
          <span>Add Turbine</span>
        </button>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-700">{error}</div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[...Array(3)].map((_, i) => (
            <div key={i} className="h-56 bg-white border border-slate-200 rounded-xl animate-pulse" />
          ))}
        </div>
      ) : turbines.length === 0 ? (
        <div className="card-surface p-10 text-center text-sm text-slate-500">
          No turbines configured yet. Click <strong>Add Turbine</strong> to create one.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {turbines.map((t) => (
            <div key={t.id} className="card-surface card-surface-hover p-5 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center">
                      <Wind className="w-4 h-4" />
                    </div>
                    <div>
                      <h2 className="font-semibold text-slate-900">{t.name}</h2>
                      <p className="text-xs text-slate-500 flex items-center gap-1">
                        <MapPin className="w-3 h-3" />
                        {t.location_name}
                      </p>
                    </div>
                  </div>
                  <StatusBadge status={t.operational_status} />
                </div>

                <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
                  <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200/70">
                    <p className="text-slate-500">Rated Capacity</p>
                    <p className="font-semibold text-slate-900 mt-0.5">{t.rated_power_kw.toLocaleString()} kW</p>
                  </div>
                  <div className="p-2.5 rounded-lg bg-emerald-50/50 border border-emerald-200/70">
                    <p className="text-emerald-800">Predicted Output</p>
                    <p className="font-semibold text-emerald-700 mt-0.5">
                      {t.predicted_power_kw !== null ? `${t.predicted_power_kw.toLocaleString()} kW` : '—'}
                    </p>
                  </div>
                </div>

                <p className="mt-3 text-xs text-slate-600 leading-relaxed">{t.status_reason}</p>
                <p className="mt-1.5 text-[11px] text-slate-400">
                  Envelope: {t.cut_in_speed_ms}–{t.cut_out_speed_ms} m/s · Rated @ {t.rated_speed_ms} m/s
                </p>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => toggleMaintenance(t)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-slate-200 hover:bg-slate-50 text-slate-700"
                >
                  <Wrench className="w-3.5 h-3.5" />
                  <span>{t.status_override === 'Maintenance' ? 'Exit Maintenance' : 'Maintenance'}</span>
                </button>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => openEdit(t)}
                    className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100"
                    aria-label="Edit turbine"
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(t)}
                    className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50"
                    aria-label="Delete turbine"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 max-w-lg w-full p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-slate-900">
                {editingId ? 'Edit Turbine' : 'Add New Turbine'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Turbine Name</label>
                  <input
                    type="text"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Location Name</label>
                  <input
                    type="text"
                    value={form.location_name}
                    onChange={(e) => setForm({ ...form, location_name: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Latitude</label>
                  <input
                    type="number"
                    step="0.0001"
                    value={form.latitude}
                    onChange={(e) => setForm({ ...form, latitude: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Longitude</label>
                  <input
                    type="number"
                    step="0.0001"
                    value={form.longitude}
                    onChange={(e) => setForm({ ...form, longitude: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Rated Power (kW)</label>
                  <input
                    type="number"
                    step="50"
                    value={form.rated_power_kw}
                    onChange={(e) => setForm({ ...form, rated_power_kw: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Cut-In Speed (m/s)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={form.cut_in_speed_ms}
                    onChange={(e) => setForm({ ...form, cut_in_speed_ms: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Rated Speed (m/s)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={form.rated_speed_ms}
                    onChange={(e) => setForm({ ...form, rated_speed_ms: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Cut-Out Speed (m/s)</label>
                  <input
                    type="number"
                    step="0.5"
                    value={form.cut_out_speed_ms}
                    onChange={(e) => setForm({ ...form, cut_out_speed_ms: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Notes</label>
                <textarea
                  rows="2"
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-sm text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-medium hover:bg-emerald-700 disabled:opacity-60"
                >
                  {saving ? 'Saving...' : editingId ? 'Update Turbine' : 'Create Turbine'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
