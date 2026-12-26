import { useEffect, useState, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Search, UserPlus, Mail, LayoutGrid, List, CheckCircle2, Ban, UserCheck, Copy } from 'lucide-react';
import axiosClient from '../../api/axiosClient';
import { useAuth } from '../../context/AuthContext';
import { useDebounce } from '../../hooks/useDebounce';
import { PageHeader, Badge, Avatar, Modal, EmptyState, SkeletonRows } from '../../components/common';
import { DEPARTMENTS, EMPLOYMENT_TYPES, EXPERIENCE_LEVELS } from '../../utils/constants';

export default function MembersPage() {
  const { isAdmin } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [view, setView] = useState('table');
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search);
  const [department, setDepartment] = useState('');
  const [status, setStatus] = useState('');

  const [addOpen, setAddOpen] = useState(params.get('new') === '1');
  const [inviteOpen, setInviteOpen] = useState(false);
  const [invitations, setInvitations] = useState([]);

  const [form, setForm] = useState({
    fullName: '', email: '', password: '', phone: '', designation: 'Software Engineer',
    department: 'Engineering - Software', role: 'member', employmentType: 'Full-time',
    experienceLevel: 'Mid', weeklyCapacityHours: 40, skills: '',
  });
  const [invForm, setInvForm] = useState({ email: '', intendedRole: 'member', department: 'Engineering - Software', maxUses: 1, expiresInDays: 7, autoApprove: true });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (debouncedSearch) qs.set('search', debouncedSearch);
      if (department) qs.set('department', department);
      if (status) qs.set('status', status);
      const res = await axiosClient.get(`/users?${qs.toString()}`);
      setMembers(res.data.data || []);
    } catch (err) {
      toast.error(err.userMessage);
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, department, status]);

  const loadInvites = useCallback(async () => {
    if (!isAdmin) return;
    try {
      const res = await axiosClient.get('/invitations');
      setInvitations(res.data.data || []);
    } catch { /* silent */ }
  }, [isAdmin]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (inviteOpen) loadInvites(); }, [inviteOpen, loadInvites]);

  const handleCreate = async (e) => {
    e.preventDefault();
    try {
      await axiosClient.post('/users', form);
      toast.success('Team member added successfully');
      setAddOpen(false);
      setForm({ fullName: '', email: '', password: '', phone: '', designation: 'Software Engineer', department: 'Engineering - Software', role: 'member', employmentType: 'Full-time', experienceLevel: 'Mid', weeklyCapacityHours: 40, skills: '' });
      load();
    } catch (err) {
      toast.error(err.userMessage);
    }
  };

  const handleInvite = async (e) => {
    e.preventDefault();
    try {
      const res = await axiosClient.post('/invitations', invForm);
      toast.success(`Invitation code created: ${res.data.data.code}`);
      setInvForm({ email: '', intendedRole: 'member', department: 'Engineering - Software', maxUses: 1, expiresInDays: 7, autoApprove: true });
      loadInvites();
    } catch (err) {
      toast.error(err.userMessage);
    }
  };

  const changeStatus = async (userId, nextStatus) => {
    try {
      await axiosClient.patch(`/users/${userId}/status`, { status: nextStatus });
      toast.success(`Member status updated to ${nextStatus}`);
      load();
    } catch (err) {
      toast.error(err.userMessage);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Team Members"
        subtitle={`${members.length} team member(s) in your organization`}
        actions={
          <>
            {isAdmin && (
              <>
                <button onClick={() => setInviteOpen(true)} className="btn-secondary">
                  <Mail className="w-4 h-4" /> Invitations
                </button>
                <button onClick={() => setAddOpen(true)} className="btn-primary">
                  <UserPlus className="w-4 h-4" /> Add Member
                </button>
              </>
            )}
          </>
        }
      />

      <div className="card p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by name, email, employee ID..." className="input-field pl-9 py-2" />
        </div>
        <select value={department} onChange={(e) => setDepartment(e.target.value)} className="input-field py-2 w-auto">
          <option value="">All Departments</option>
          {DEPARTMENTS.map((d) => <option key={d} value={d}>{d}</option>)}
        </select>
        <select value={status} onChange={(e) => setStatus(e.target.value)} className="input-field py-2 w-auto">
          <option value="">All Statuses</option>
          {['Active', 'Pending', 'Suspended', 'Deactivated'].map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <div className="flex rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden">
          <button onClick={() => setView('table')} className={`p-2 ${view === 'table' ? 'bg-brand-600 text-white' : 'bg-white dark:bg-slate-800 text-slate-500'}`}><List className="w-4 h-4" /></button>
          <button onClick={() => setView('card')} className={`p-2 ${view === 'card' ? 'bg-brand-600 text-white' : 'bg-white dark:bg-slate-800 text-slate-500'}`}><LayoutGrid className="w-4 h-4" /></button>
        </div>
      </div>

      {loading ? (
        <div className="card"><SkeletonRows rows={6} /></div>
      ) : members.length === 0 ? (
        <div className="card"><EmptyState title="No members found" description="Try adjusting filters or invite new team members." /></div>
      ) : view === 'table' ? (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs uppercase text-slate-500">
                <tr>
                  <th className="text-left px-4 py-3 font-semibold">Member</th>
                  <th className="text-left px-4 py-3 font-semibold">Role / Dept</th>
                  <th className="text-left px-4 py-3 font-semibold">Type</th>
                  <th className="text-left px-4 py-3 font-semibold">Projects / Tasks</th>
                  <th className="text-left px-4 py-3 font-semibold">Status</th>
                  <th className="text-right px-4 py-3 font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {members.map((m) => (
                  <tr key={m._id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3 cursor-pointer" onClick={() => navigate(`/members/${m._id}`)}>
                        <Avatar name={m.fullName} src={m.profilePhoto} size="sm" />
                        <div>
                          <p className="font-semibold text-slate-900 dark:text-white">{m.fullName}</p>
                          <p className="text-xs text-slate-500">{m.employeeId} · {m.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-700 dark:text-slate-200 capitalize">{m.role} · {m.designation}</p>
                      <p className="text-xs text-slate-500">{m.department}</p>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                      {m.employmentType}<br /><span className="text-slate-400">{m.weeklyCapacityHours}h/wk</span>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                      {m.assignedProjectsCount || 0} project(s)<br />
                      <span className="text-slate-400">{m.taskStats?.active || 0} active · {m.taskStats?.completed || 0} done</span>
                    </td>
                    <td className="px-4 py-3"><Badge label={m.accountStatus} /></td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button onClick={() => navigate(`/members/${m._id}`)} className="text-xs font-medium text-brand-600 hover:underline px-2">View</button>
                        {isAdmin && m.accountStatus === 'Pending' && (
                          <button onClick={() => changeStatus(m._id, 'Active')} title="Approve" className="p-1.5 rounded-lg bg-emerald-50 text-emerald-600 hover:bg-emerald-100"><CheckCircle2 className="w-4 h-4" /></button>
                        )}
                        {isAdmin && m.accountStatus === 'Active' && (
                          <button onClick={() => changeStatus(m._id, 'Suspended')} title="Suspend" className="p-1.5 rounded-lg bg-red-50 text-red-600 hover:bg-red-100"><Ban className="w-4 h-4" /></button>
                        )}
                        {isAdmin && (m.accountStatus === 'Suspended' || m.accountStatus === 'Deactivated') && (
                          <button onClick={() => changeStatus(m._id, 'Active')} title="Reactivate" className="p-1.5 rounded-lg bg-emerald-50 text-emerald-600 hover:bg-emerald-100"><UserCheck className="w-4 h-4" /></button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {members.map((m) => (
            <div key={m._id} onClick={() => navigate(`/members/${m._id}`)} className="card p-5 hover:shadow-card-hover cursor-pointer transition-shadow">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <Avatar name={m.fullName} src={m.profilePhoto} size="md" />
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-white">{m.fullName}</p>
                    <p className="text-xs text-slate-500">{m.designation}</p>
                  </div>
                </div>
                <Badge label={m.accountStatus} />
              </div>
              <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
                <span>{m.department}</span>
                <span>{m.assignedProjectsCount || 0} proj · {m.taskStats?.active || 0} tasks</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add Member Modal */}
      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Add Team Member" size="lg">
        <form onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="label-text">Full Name *</label>
            <input required value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} className="input-field" />
          </div>
          <div>
            <label className="label-text">Email *</label>
            <input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="input-field" />
          </div>
          <div>
            <label className="label-text">Temporary Password</label>
            <input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="Default: Welcome@12345" className="input-field" />
          </div>
          <div>
            <label className="label-text">Phone</label>
            <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="input-field" />
          </div>
          <div>
            <label className="label-text">Designation</label>
            <input value={form.designation} onChange={(e) => setForm({ ...form, designation: e.target.value })} className="input-field" />
          </div>
          <div>
            <label className="label-text">Department</label>
            <select value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} className="input-field">
              {DEPARTMENTS.map((d) => <option key={d}>{d}</option>)}
            </select>
          </div>
          <div>
            <label className="label-text">Role</label>
            <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} className="input-field">
              <option value="member">Team Member</option>
              <option value="manager">Project Manager</option>
              <option value="admin">Admin</option>
            </select>
          </div>
          <div>
            <label className="label-text">Employment Type</label>
            <select value={form.employmentType} onChange={(e) => setForm({ ...form, employmentType: e.target.value })} className="input-field">
              {EMPLOYMENT_TYPES.map((t) => <option key={t}>{t}</option>)}
            </select>
          </div>
          <div>
            <label className="label-text">Experience Level</label>
            <select value={form.experienceLevel} onChange={(e) => setForm({ ...form, experienceLevel: e.target.value })} className="input-field">
              {EXPERIENCE_LEVELS.map((l) => <option key={l}>{l}</option>)}
            </select>
          </div>
          <div>
            <label className="label-text">Weekly Capacity (Hours)</label>
            <input type="number" value={form.weeklyCapacityHours} onChange={(e) => setForm({ ...form, weeklyCapacityHours: e.target.value })} className="input-field" />
          </div>
          <div className="sm:col-span-2">
            <label className="label-text">Skills (comma separated)</label>
            <input value={form.skills} onChange={(e) => setForm({ ...form, skills: e.target.value })} placeholder="React, Node.js, STM32, PCB Design" className="input-field" />
          </div>
          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setAddOpen(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Create Member</button>
          </div>
        </form>
      </Modal>

      {/* Invitations Modal */}
      <Modal open={inviteOpen} onClose={() => setInviteOpen(false)} title="Organization Invitations" size="xl">
        <form onSubmit={handleInvite} className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-6 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50">
          <input value={invForm.email} onChange={(e) => setInvForm({ ...invForm, email: e.target.value })} placeholder="Email (optional)" className="input-field" />
          <select value={invForm.intendedRole} onChange={(e) => setInvForm({ ...invForm, intendedRole: e.target.value })} className="input-field">
            <option value="member">Team Member</option>
            <option value="manager">Project Manager</option>
          </select>
          <button type="submit" className="btn-primary">Generate Invite Code</button>
        </form>
        <div className="space-y-2">
          {invitations.map((inv) => (
            <div key={inv._id} className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-700 text-sm">
              <div>
                <span className="font-mono font-bold text-brand-700 dark:text-brand-400">{inv.code}</span>
                <span className="ml-2 text-xs text-slate-500 capitalize">{inv.intendedRole} · {inv.usedCount}/{inv.maxUses} used {inv.email ? `· ${inv.email}` : ''}</span>
              </div>
              <div className="flex items-center gap-2">
                <Badge label={inv.isRevoked ? 'Cancelled' : 'Active'} />
                <button
                  onClick={() => { navigator.clipboard.writeText(inv.code); toast.success('Code copied!'); }}
                  className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Copy className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </Modal>
    </div>
  );
}

