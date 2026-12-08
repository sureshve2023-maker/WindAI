import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowRight, Lock, Mail, Wind } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!email.trim() || !password) {
      setError('Please enter both your email address and password.');
      return;
    }
    setSubmitting(true);
    try {
      await login(email.trim(), password);
      navigate('/');
    } catch (err) {
      setError(err.message || 'Unable to sign in. Please verify your credentials.');
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemo = (demoEmail, demoPassword) => {
    setEmail(demoEmail);
    setPassword(demoPassword);
    setError('');
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center">
        <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-emerald-600 text-white shadow-sm mb-4">
          <Wind className="w-6 h-6" />
        </div>
        <h1 className="font-serif text-3xl font-semibold tracking-tight text-slate-900">WindAI</h1>
        <p className="mt-1.5 text-sm text-slate-600">Intelligent Wind Energy Management</p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md space-y-4">
        <div className="card-surface p-6 sm:p-8">
          <h2 className="text-lg font-semibold text-slate-900 mb-1">Sign in to your account</h2>
          <p className="text-sm text-slate-500 mb-6">Access ML wind power forecasts and turbine analytics.</p>

          {error && (
            <div className="mb-4 p-3 rounded-lg bg-rose-50 border border-rose-200 flex items-start gap-2.5 text-sm text-rose-700">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Email address</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="operator@windai.edu"
                  className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Password</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600"
                  required
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
            >
              <span>{submitting ? 'Signing in...' : 'Sign in'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <p className="mt-5 text-center text-sm text-slate-600">
            Need an operator account?{' '}
            <Link to="/register" className="font-medium text-emerald-600 hover:text-emerald-700">
              Create account
            </Link>
          </p>
        </div>

        {/* Clearly labelled demo credentials */}
        <div className="card-surface p-4 bg-slate-50/70">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
            Demo Credentials (Academic Evaluation)
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
            <button
              type="button"
              onClick={() => fillDemo('demo@windai.edu', 'WindDemo2026!')}
              className="text-left p-2.5 rounded-lg bg-white border border-slate-200 hover:border-emerald-300 transition-colors"
            >
              <p className="font-semibold text-slate-800">Demo Operator</p>
              <p className="text-slate-500 truncate">demo@windai.edu</p>
              <p className="text-emerald-600 mt-0.5 font-medium">Click to fill</p>
            </button>
            <button
              type="button"
              onClick={() => fillDemo('admin@windai.edu', 'AdminWind2026!')}
              className="text-left p-2.5 rounded-lg bg-white border border-slate-200 hover:border-emerald-300 transition-colors"
            >
              <p className="font-semibold text-slate-800">Demo Admin</p>
              <p className="text-slate-500 truncate">admin@windai.edu</p>
              <p className="text-emerald-600 mt-0.5 font-medium">Click to fill</p>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
