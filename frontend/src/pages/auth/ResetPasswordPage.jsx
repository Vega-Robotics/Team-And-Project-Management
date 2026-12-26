import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { KeyRound } from 'lucide-react';
import axiosClient from '../../api/axiosClient';
import { PasswordStrength } from '../../components/common';

export default function ResetPasswordPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [email, setEmail] = useState(params.get('email') || '');
  const [token, setToken] = useState(params.get('token') || '');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await axiosClient.post('/auth/reset-password', { email, token, password });
      toast.success(res.data.message);
      navigate('/auth');
    } catch (err) {
      toast.error(err.userMessage);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-slate-50 dark:bg-slate-950">
      <div className="w-full max-w-md card p-8">
        <div className="w-11 h-11 rounded-2xl bg-brand-50 text-brand-600 flex items-center justify-center mb-4">
          <KeyRound className="w-5 h-5" />
        </div>
        <h1 className="text-xl font-bold text-slate-900 dark:text-white">Reset password</h1>
        <p className="text-sm text-slate-500 mt-1 mb-6">Choose a strong new password for your account.</p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="label-text">Email</label>
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="input-field" />
          </div>
          <div>
            <label className="label-text">Reset Token</label>
            <input required value={token} onChange={(e) => setToken(e.target.value)} className="input-field" />
          </div>
          <div>
            <label className="label-text">New Password</label>
            <input type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} className="input-field" />
            <PasswordStrength password={password} />
          </div>
          <button type="submit" disabled={loading} className="btn-primary w-full">
            {loading ? 'Updating...' : 'Reset Password'}
          </button>
        </form>

        <Link to="/auth" className="mt-6 block text-center text-xs font-medium text-brand-600 hover:underline">
          Back to Sign In
        </Link>
      </div>
    </div>
  );
}

