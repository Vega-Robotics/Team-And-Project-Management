import { useState } from 'react';
import toast from 'react-hot-toast';
import { Save } from 'lucide-react';
import axiosClient from '../../api/axiosClient';
import { useAuth } from '../../context/AuthContext';
import { PageHeader, Avatar, Badge } from '../../components/common';

export default function ProfilePage() {
  const { user, refreshMe } = useAuth();
  const [form, setForm] = useState({
    fullName: user?.fullName || '',
    phone: user?.phone || '',
    bio: user?.bio || '',
    skills: (user?.skills || []).join(', '),
    availabilityStatus: user?.availabilityStatus || 'Available',
  });
  const [saving, setSaving] = useState(false);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await axiosClient.put(`/users/${user._id}`, form);
      await refreshMe();
      toast.success('Profile updated');
    } catch (err) {
      toast.error(err.userMessage);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5 max-w-3xl">
      <PageHeader title="My Profile" subtitle="Manage your personal details, skills, and availability" />
      <div className="card p-6 flex items-center gap-4">
        <Avatar name={user?.fullName} src={user?.profilePhoto} size="xl" />
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">{user?.fullName}</h2>
          <p className="text-sm text-slate-500">{user?.designation} · {user?.department}</p>
          <div className="flex items-center gap-2 mt-1.5">
            <Badge label={user?.accountStatus || 'Active'} />
            <span className="text-xs font-mono text-slate-400">{user?.employeeId}</span>
          </div>
        </div>
      </div>

      <form onSubmit={handleSave} className="card p-6 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div><label className="label-text">Full Name</label><input value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} className="input-field" /></div>
          <div><label className="label-text">Phone Number</label><input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="input-field" /></div>
          <div>
            <label className="label-text">Availability Status</label>
            <select value={form.availabilityStatus} onChange={(e) => setForm({ ...form, availabilityStatus: e.target.value })} className="input-field">
              {['Available', 'Busy', 'Partially Available', 'On Leave', 'Unavailable'].map((s) => <option key={s}>{s}</option>)}
            </select>
          </div>
          <div><label className="label-text">Email (read-only)</label><input disabled value={user?.email || ''} className="input-field bg-slate-100 dark:bg-slate-800" /></div>
          <div className="sm:col-span-2"><label className="label-text">Skills (comma separated)</label><input value={form.skills} onChange={(e) => setForm({ ...form, skills: e.target.value })} className="input-field" /></div>
          <div className="sm:col-span-2"><label className="label-text">Bio</label><textarea rows={3} value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} className="input-field" /></div>
        </div>
        <div className="flex justify-end">
          <button type="submit" disabled={saving} className="btn-primary"><Save className="w-4 h-4" /> {saving ? 'Saving...' : 'Update Profile'}</button>
        </div>
      </form>
    </div>
  );
}

