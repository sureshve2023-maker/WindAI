import { useEffect, useState } from 'react';
import { Activity, Database, RefreshCw, ShieldCheck, Users, Wind } from 'lucide-react';
import { KpiCard } from '../components/KpiCard';
import { apiFetch } from '../services/api';

export function AdminPage() {
  const [overview, setOverview] = useState(null);
  const [users, setUsers] = useState([]);
  const [datasetPath, setDatasetPath] = useState('');
  const [training, setTraining] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const loadAdmin = async () => {
    setError('');
    try {
      const [ov, uList] = await Promise.all([apiFetch('/admin/overview'), apiFetch('/admin/users')]);
      setOverview(ov);
      setUsers(uList);
      setDatasetPath(ov.dataset_path);
    } catch (err) {
      setError(err.message || 'Failed to load admin overview.');
    }
  };

  useEffect(() => {
    loadAdmin();
  }, []);

  const handleRetrain = async () => {
    setTraining(true);
    setMessage('');
    setError('');
    try {
      const res = await apiFetch('/predictions/model/train', { method: 'POST' });
      setMessage(
        `Model retrained: R² = ${res.metrics.r2_score.toFixed(4)}, MAE = ${res.metrics.mae.toFixed(2)} kW`
      );
      await loadAdmin();
    } catch (err) {
      setError(err.message || 'Model retraining failed.');
    } finally {
      setTraining(false);
    }
  };

  const handleDatasetUpdate = async (e) => {
    e.preventDefault();
    setMessage('');
    setError('');
    try {
      const res = await apiFetch('/admin/dataset', {
        method: 'POST',
        body: JSON.stringify({ dataset_path: datasetPath }),
      });
      setMessage(res.message);
      await loadAdmin();
    } catch (err) {
      setError(err.message || 'Failed to update dataset configuration.');
    }
  };

  const toggleUserActive = async (u) => {
    try {
      await apiFetch(`/admin/users/${u.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ is_active: !u.is_active }),
      });
      await loadAdmin();
    } catch (err) {
      setError(err.message || 'Failed to update user.');
    }
  };

  const toggleUserRole = async (u) => {
    const nextRole = u.role === 'admin' ? 'operator' : 'admin';
    try {
      await apiFetch(`/admin/users/${u.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ role: nextRole }),
      });
      await loadAdmin();
    } catch (err) {
      setError(err.message || 'Failed to update user role.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-slate-900">
            System Administration
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Manage users, dataset configuration, Random Forest training, and system activity.
          </p>
        </div>

        <button
          type="button"
          onClick={handleRetrain}
          disabled={training}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium disabled:opacity-60"
        >
          <RefreshCw className={`w-4 h-4 ${training ? 'animate-spin' : ''}`} />
          <span>{training ? 'Training Model...' : 'Retrain ML Model'}</span>
        </button>
      </div>

      {message && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-800">
          {message}
        </div>
      )}
      {error && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-700">{error}</div>
      )}

      {overview && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <KpiCard title="Total Users" value={overview.total_users} icon={Users} />
            <KpiCard title="Total Turbines" value={overview.total_turbines} icon={Wind} />
            <KpiCard title="Total Predictions" value={overview.total_predictions} icon={Activity} />
            <KpiCard
              title="Model Status"
              value={overview.model_trained ? 'Trained' : 'Pending'}
              subtitle={
                overview.model_r2 !== null
                  ? `R²: ${overview.model_r2.toFixed(4)} · ${overview.api_connection_status}`
                  : overview.api_connection_status
              }
              icon={ShieldCheck}
            />
          </div>

          <div className="card-surface p-5">
            <div className="flex items-center gap-2 mb-3">
              <Database className="w-4 h-4 text-emerald-600" />
              <h2 className="text-base font-semibold text-slate-900">Dataset Configuration</h2>
            </div>
            <p className="text-xs text-slate-500 mb-3">
              Active dataset rows: {overview.dataset_rows ?? 'Unknown'} · Status:{' '}
              {overview.dataset_exists ? 'Available' : 'Missing'}
            </p>
            <form onSubmit={handleDatasetUpdate} className="flex flex-col sm:flex-row gap-3">
              <input
                type="text"
                value={datasetPath}
                onChange={(e) => setDatasetPath(e.target.value)}
                className="flex-1 px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium"
              >
                Apply & Retrain
              </button>
            </form>
          </div>
        </>
      )}

      {/* User Management */}
      <div className="card-surface p-5">
        <h2 className="text-base font-semibold text-slate-900 mb-3">User Accounts</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-xs uppercase text-slate-500 border-b border-slate-200">
              <tr>
                <th className="py-2 pr-4">Name</th>
                <th className="py-2 pr-4">Email</th>
                <th className="py-2 pr-4">Role</th>
                <th className="py-2 pr-4">Status</th>
                <th className="py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="py-2.5 pr-4 font-medium text-slate-900">{u.full_name}</td>
                  <td className="py-2.5 pr-4 text-slate-600">{u.email}</td>
                  <td className="py-2.5 pr-4 capitalize">{u.role}</td>
                  <td className="py-2.5 pr-4">
                    <span
                      className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                        u.is_active ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                      }`}
                    >
                      {u.is_active ? 'Active' : 'Disabled'}
                    </span>
                  </td>
                  <td className="py-2.5 text-right space-x-2">
                    <button
                      type="button"
                      onClick={() => toggleUserRole(u)}
                      className="text-xs px-2.5 py-1 rounded border border-slate-200 hover:bg-slate-50"
                    >
                      Switch Role
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleUserActive(u)}
                      className="text-xs px-2.5 py-1 rounded border border-slate-200 hover:bg-slate-50"
                    >
                      {u.is_active ? 'Disable' : 'Enable'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Activity Log */}
      {overview && (
        <div className="card-surface p-5">
          <h2 className="text-base font-semibold text-slate-900 mb-3">Recent System Activity</h2>
          <div className="space-y-2.5">
            {overview.recent_activity.map((log) => (
              <div key={log.id} className="p-3 rounded-lg bg-slate-50 border border-slate-200/70 flex flex-wrap justify-between gap-2 text-xs">
                <div>
                  <span className="font-semibold text-slate-900">{log.action}</span>
                  <span className="text-slate-600 ml-2">{log.details}</span>
                </div>
                <span className="text-slate-400">
                  {log.user_email || 'System'} · {new Date(log.created_at).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
