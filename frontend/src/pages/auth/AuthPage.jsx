import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import toast from 'react-hot-toast';
import { Eye, EyeOff, ShieldCheck, Users, CheckCircle2, Cpu, BarChart3, Lock } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { PasswordStrength } from '../../components/common';
import { DEPARTMENTS } from '../../utils/constants';

export default function AuthPage() {
  const [searchParams] = useSearchParams();
  const initialTab = searchParams.get('tab') === 'admin' ? 'admin' : 'member';
  const initialInvite = searchParams.get('invite') || '';

  const [portalTab, setPortalTab] = useState(initialTab); // 'admin' | 'member'
  const [mode, setMode] = useState(initialInvite ? 'register' : 'login'); // 'login' | 'register'
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [regResult, setRegResult] = useState(null);

  const { login, register: registerAccount } = useAuth();
  const navigate = useNavigate();

  const {
    register,
    handleSubmit,
    watch,
    reset,
    formState: { errors },
  } = useForm({
    defaultValues: {
      invitationCode: initialInvite,
      department: 'Engineering - Software',
    },
  });

  const passwordValue = watch('password', '');

  const switchTab = (tab) => {
    setPortalTab(tab);
    setRegResult(null);
    reset({ invitationCode: initialInvite, department: 'Engineering - Software' });
  };

  const onSubmit = async (values) => {
    setSubmitting(true);
    setRegResult(null);
    try {
      if (mode === 'login') {
        const user = await login({
          email: values.email,
          password: values.password,
          portalTab,
        });
        toast.success(`Welcome back, ${user.fullName}!`);
        navigate(user.role === 'member' ? '/member-dashboard' : '/dashboard');
      } else {
        if (values.password !== values.confirmPassword) {
          toast.error('Passwords do not match.');
          setSubmitting(false);
          return;
        }
        const res = await registerAccount({
          fullName: values.fullName,
          email: values.email,
          password: values.password,
          phone: values.phone || '',
          designation: values.designation,
          department: values.department,
          invitationCode: values.invitationCode,
          portalTab,
        });
        toast.success(res.message);
        setRegResult(res);
      }
    } catch (err) {
      toast.error(err.userMessage || 'Authentication failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950">
      {/* Left Brand Panel */}
      <div className="hidden lg:flex lg:w-[46%] bg-gradient-to-br from-navy-950 via-navy-900 to-brand-900 text-white p-12 flex-col justify-between relative overflow-hidden">
        <div className="absolute -top-24 -right-24 w-96 h-96 rounded-full bg-brand-500/15 blur-3xl" />
        <div className="absolute -bottom-24 -left-24 w-96 h-96 rounded-full bg-navy-400/15 blur-3xl" />

        <div className="relative z-10 flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-brand-500 to-navy-400 flex items-center justify-center font-extrabold text-xl shadow-lg">
            V
          </div>
          <div>
            <p className="text-xl font-bold tracking-tight">Vega Robotics Pvt Ltd</p>
            <p className="text-xs text-slate-300">Team &amp; Project Management Platform</p>
          </div>
        </div>

        <div className="relative z-10 space-y-6">
          <h1 className="text-4xl font-extrabold leading-tight">
            Built for software &amp; hardware engineering teams.
          </h1>
          <p className="text-slate-300 text-base max-w-md leading-relaxed">
            Manage multi-disciplinary projects, tasks, live attendance, daily work reports, private leave requests, payments, hardware assets, and automated executive summaries in one secure workspace.
          </p>
          <div className="grid grid-cols-1 gap-3 pt-2">
            {[
              { icon: Cpu, text: 'Software, Hardware, Embedded & AI Project Tracking' },
              { icon: BarChart3, text: 'Automated Daily, Weekly & Monthly PDF/Excel Reports' },
              { icon: Lock, text: 'Strict Role-Based Security & Private Finance / Leave' },
            ].map((item) => (
              <div key={item.text} className="flex items-center gap-3 text-sm text-slate-200">
                <div className="p-2 rounded-lg bg-white/10">
                  <item.icon className="w-4 h-4 text-brand-300" />
                </div>
                <span>{item.text}</span>
              </div>
            ))}
          </div>
        </div>

        <p className="relative z-10 text-xs text-slate-400">
          © {new Date().getFullYear()} Vega Robotics Pvt Ltd · Secure JWT Cookie Auth
        </p>
      </div>

      {/* Right Auth Form */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md">
          <div className="lg:hidden flex items-center gap-2.5 mb-6">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-navy-800 to-brand-600 text-white font-bold flex items-center justify-center">V</div>
            <span className="text-lg font-bold text-slate-900 dark:text-white">Vega Robotics</span>
          </div>

          <div className="card p-6 sm:p-8 shadow-lg">
            {/* Portal Tabs */}
            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl mb-6">
              <button
                type="button"
                onClick={() => switchTab('admin')}
                className={`flex items-center justify-center gap-2 py-2.5 rounded-lg text-xs sm:text-sm font-semibold transition-all ${
                  portalTab === 'admin'
                    ? 'bg-white dark:bg-slate-900 text-navy-800 dark:text-white shadow-sm'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                }`}
              >
                <ShieldCheck className="w-4 h-4" />
                Admin / Manager
              </button>
              <button
                type="button"
                onClick={() => switchTab('member')}
                className={`flex items-center justify-center gap-2 py-2.5 rounded-lg text-xs sm:text-sm font-semibold transition-all ${
                  portalTab === 'member'
                    ? 'bg-white dark:bg-slate-900 text-navy-800 dark:text-white shadow-sm'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                }`}
              >
                <Users className="w-4 h-4" />
                Team Member
              </button>
            </div>

            <div className="mb-5">
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                {mode === 'login' ? 'Sign in to' : 'Create'} {portalTab === 'admin' ? 'Admin / Manager' : 'Team Member'} account
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {mode === 'register' && portalTab === 'admin'
                  ? 'Requires a valid Manager invitation code. Admin accounts are provisioned via secure setup.'
                  : mode === 'register'
                  ? 'Requires a valid organization or invitation code.'
                  : 'Enter your credentials to access your workspace.'}
              </p>
            </div>

            {regResult && (
              <div className="mb-4 p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-200">
                <div className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
                  <div>
                    <p className="font-semibold">{regResult.message}</p>
                    {regResult.data?.verificationTokenPreview && (
                      <p className="mt-1 break-all">
                        Dev verify link:{' '}
                        <Link
                          className="underline font-medium"
                          to={`/verify-email?token=${regResult.data.verificationTokenPreview}&email=${encodeURIComponent(regResult.data.user.email)}`}
                        >
                          Verify email now
                        </Link>
                      </p>
                    )}
                  </div>
                </div>
              </div>
            )}

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              {mode === 'register' && (
                <>
                  <div>
                    <label className="label-text">Full Name *</label>
                    <input
                      {...register('fullName', { required: 'Full name is required' })}
                      placeholder="e.g. Aarav Sharma"
                      className="input-field"
                    />
                    {errors.fullName && <p className="text-xs text-red-500 mt-1">{errors.fullName.message}</p>}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="label-text">Designation *</label>
                      <input
                        {...register('designation', { required: 'Designation is required' })}
                        placeholder={portalTab === 'admin' ? 'Project Manager' : 'Embedded Engineer'}
                        className="input-field"
                      />
                    </div>
                    <div>
                      <label className="label-text">Phone (Optional)</label>
                      <input {...register('phone')} placeholder="+91 98765 43210" className="input-field" />
                    </div>
                  </div>

                  <div>
                    <label className="label-text">Department *</label>
                    <select {...register('department')} className="input-field">
                      {DEPARTMENTS.map((d) => (
                        <option key={d} value={d}>{d}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="label-text">Organization / Invitation Code *</label>
                    <input
                      {...register('invitationCode', { required: 'Invitation or organization code is required' })}
                      placeholder={portalTab === 'admin' ? 'INV-XXXXXXXX' : 'VEGA-2026 or INV-XXXXXXXX'}
                      className="input-field uppercase"
                    />
                    {errors.invitationCode && <p className="text-xs text-red-500 mt-1">{errors.invitationCode.message}</p>}
                  </div>
                </>
              )}

              <div>
                <label className="label-text">Email Address *</label>
                <input
                  type="email"
                  {...register('email', { required: 'Email is required' })}
                  placeholder="you@company.com"
                  className="input-field"
                />
                {errors.email && <p className="text-xs text-red-500 mt-1">{errors.email.message}</p>}
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Password *</label>
                  {mode === 'login' && (
                    <Link to="/forgot-password" className="text-xs font-medium text-brand-600 hover:underline">
                      Forgot password?
                    </Link>
                  )}
                </div>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    {...register('password', {
                      required: 'Password is required',
                      ...(mode === 'register'
                        ? { minLength: { value: 8, message: 'At least 8 characters' } }
                        : {}),
                    })}
                    placeholder="Enter password"
                    className="input-field pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {mode === 'register' && <PasswordStrength password={passwordValue} />}
                {errors.password && <p className="text-xs text-red-500 mt-1">{errors.password.message}</p>}
              </div>

              {mode === 'register' && (
                <div>
                  <label className="label-text">Confirm Password *</label>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    {...register('confirmPassword', { required: 'Please confirm password' })}
                    placeholder="Re-enter password"
                    className="input-field"
                  />
                </div>
              )}

              <button type="submit" disabled={submitting} className="btn-primary w-full py-2.5">
                {submitting ? 'Please wait...' : mode === 'login' ? 'Sign In' : 'Create Account'}
              </button>
            </form>

            <div className="mt-5 pt-5 border-t border-slate-100 dark:border-slate-800 text-center text-xs text-slate-500 dark:text-slate-400">
              {mode === 'login' ? (
                <>
                  Don&apos;t have an account?{' '}
                  <button type="button" onClick={() => { setMode('register'); setRegResult(null); }} className="font-semibold text-brand-600 hover:underline">
                    Register with invitation
                  </button>
                </>
              ) : (
                <>
                  Already have an account?{' '}
                  <button type="button" onClick={() => { setMode('login'); setRegResult(null); }} className="font-semibold text-brand-600 hover:underline">
                    Sign in
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

