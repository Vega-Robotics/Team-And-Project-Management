import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Save } from 'lucide-react';
import axiosClient from '../../api/axiosClient';
import { PageHeader, SkeletonRows } from '../../components/common';

export default function SettingsPage() {
  const [org, setOrg] = useState(null);
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    axiosClient.get('/settings')
      .then((res) => {
        setOrg(res.data.data.organization);
        setSettings(res.data.data.settings);
      })
      .catch((err) => toast.error(err.userMessage))
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await axiosClient.put('/settings', { organization: org, settings });
      toast.success('Organization settings saved');
    } catch (err) {
      toast.error(err.userMessage);
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="card"><SkeletonRows rows={5} /></div>;

  return (
    <div className="space-y-5 max-w-4xl">
      <PageHeader title="Organization Settings" subtitle="Configure timezone, working hours, currency, and security policies" />
      <form onSubmit={handleSave} className="space-y-5">
        <div className="card p-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <h3 className="sm:col-span-2 text-sm font-semibold text-slate-900 dark:text-white">Organization Profile</h3>
          <div><label className="label-text">Organization Name</label><input value={org?.name || ''} onChange={(e) => setOrg({ ...org, name: e.target.value })} className="input-field" /></div>
          <div><label className="label-text">Organization Code (For Member Registration)</label><input disabled value={org?.code || ''} className="input-field bg-slate-100 dark:bg-slate-800 font-mono" /></div>
          <div><label className="label-text">Website</label><input value={org?.website || ''} onChange={(e) => setOrg({ ...org, website: e.target.value })} className="input-field" /></div>
          <div><label className="label-text">Support Email</label><input value={org?.email || ''} onChange={(e) => setOrg({ ...org, email: e.target.value })} className="input-field" /></div>
        </div>

        <div className="card p-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <h3 className="sm:col-span-2 text-sm font-semibold text-slate-900 dark:text-white">Work Schedule &amp; Reporting</h3>
          <div><label className="label-text">Timezone</label><input value={settings?.timezone || 'Asia/Kolkata'} onChange={(e) => setSettings({ ...settings, timezone: e.target.value })} className="input-field" /></div>
          <div><label className="label-text">Default Currency</label><input value={settings?.defaultCurrency || 'INR'} onChange={(e) => setSettings({ ...settings, defaultCurrency: e.target.value })} className="input-field" /></div>
          <div><label className="label-text">Standard Hours / Day</label><input type="number" value={settings?.standardHoursPerDay || 8} onChange={(e) => setSettings({ ...settings, standardHoursPerDay: Number(e.target.value) })} className="input-field" /></div>
          <div><label className="label-text">Standard Hours / Week</label><input type="number" value={settings?.standardHoursPerWeek || 40} onChange={(e) => setSettings({ ...settings, standardHoursPerWeek: Number(e.target.value) })} className="input-field" /></div>
          <label className="flex items-center gap-2 text-sm cursor-pointer sm:col-span-2">
            <input type="checkbox" checked={Boolean(settings?.requireAdminApprovalForRegistration)} onChange={(e) => setSettings({ ...settings, requireAdminApprovalForRegistration: e.target.checked })} className="accent-brand-600" />
            Require admin approval for new self-registered members
          </label>
          <label className="flex items-center gap-2 text-sm cursor-pointer sm:col-span-2">
            <input type="checkbox" checked={Boolean(settings?.enableLeaveBalances)} onChange={(e) => setSettings({ ...settings, enableLeaveBalances: e.target.checked })} className="accent-brand-600" />
            Enforce leave balance tracking
          </label>
        </div>

        <div className="flex justify-end">
          <button type="submit" disabled={saving} className="btn-primary"><Save className="w-4 h-4" /> {saving ? 'Saving...' : 'Save Settings'}</button>
        </div>
      </form>
    </div>
  );
}

