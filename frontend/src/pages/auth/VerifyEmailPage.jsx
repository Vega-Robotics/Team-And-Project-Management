import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, XCircle, Loader2 } from 'lucide-react';
import axiosClient from '../../api/axiosClient';

export default function VerifyEmailPage() {
  const [params] = useSearchParams();
  const [status, setStatus] = useState('loading');
  const [message, setMessage] = useState('Verifying your email...');

  useEffect(() => {
    const email = params.get('email');
    const token = params.get('token');
    if (!email || !token) {
      setStatus('error');
      setMessage('Missing verification email or token.');
      return;
    }
    axiosClient
      .post('/auth/verify-email', { email, token })
      .then((res) => {
        setStatus('success');
        setMessage(res.data.message);
      })
      .catch((err) => {
        setStatus('error');
        setMessage(err.userMessage);
      });
  }, [params]);

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-slate-50 dark:bg-slate-950">
      <div className="w-full max-w-md card p-8 text-center">
        {status === 'loading' && <Loader2 className="w-10 h-10 text-brand-600 animate-spin mx-auto mb-3" />}
        {status === 'success' && <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto mb-3" />}
        {status === 'error' && <XCircle className="w-10 h-10 text-red-500 mx-auto mb-3" />}
        <h1 className="text-lg font-bold text-slate-900 dark:text-white">Email Verification</h1>
        <p className="text-sm text-slate-500 mt-2 mb-6">{message}</p>
        <Link to="/auth" className="btn-primary inline-flex">Go to Sign In</Link>
      </div>
    </div>
  );
}

