import { useEffect, useState, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Plus, Search, Calendar, Users } from 'lucide-react';
import axiosClient from '../../api/axiosClient';
import { useAuth } from '../../context/AuthContext';
import { useDebounce } from '../../hooks/useDebounce';
import { PageHeader, Badge, ProgressBar, Modal, EmptyState, SkeletonRows, Avatar } from '../../components/common';
import { PROJECT_TYPES, PROJECT_PRIORITIES, PROJECT_STATUSES, DEPARTMENTS } from '../../utils/constants';
import { formatDate, formatCurrency } from '../../utils/formatters';

export default function ProjectsPage() {
  const { isAdmin, canAccessPayments } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [projects, setProjects] = useState([]);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState(params.get('search') || '');
  const debouncedSearch = useDebounce(search);
  const [statusFilter, setStatusFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [openModal, setOpenModal] = useState(params.get('new') === '1');

  const [form, setForm] = useState({
    name: '', description: '', clientName: '', projectType: 'Software', department: 'Engineering - Software',
    projectManager: '', teamMembers: [], startDate: '', expectedCompletionDate: '', priority: 'Medium',
    status: 'Planning', budget: 0, currency: 'INR', estimatedHours: 0, technologies: '', deliverables: '',
    requirements: '', risksAndDependencies: '', progressMode: 'tasks',
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (debouncedSearch) qs.set('search', debouncedSearch);
      if (statusFilter) qs.set('status', statusFilter);
      if (typeFilter) qs.set('projectType', typeFilter);
      const res = await axiosClient.get(`/projects?${qs.toString()}`);
      setProjects(res.data.data || []);
    } catch (err) {
      toast.error(err.userMessage);
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, statusFilter, typeFilter]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    axiosClient.get('/users?limit=100').then((r) => setUsers(r.data.data || [])).catch(() => {});
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    try {
      const res = await axiosClient.post('/projects', form);
      toast.success('Project created successfully');
      setOpenModal(false);
      navigate(`/projects/${res.data.data._id}`);
    } catch (err) {
      toast.error(err.userMessage);
    }
  };

  const toggleMember = (uid) => {
    setForm((f) => ({
      ...f,
      teamMembers: f.teamMembers.includes(uid) ? f.teamMembers.filter((id) => id !== uid) : [...f.teamMembers, uid],
    }));
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Projects"
        subtitle="Manage software, hardware, AI, and embedded engineering projects"
        actions={
          isAdmin && (
            <button onClick={() => setOpenModal(true)} className="btn-primary">
              <Plus className="w-4 h-4" /> New Project
            </button>
          )
        }
      />

      <div className="card p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search projects..." className="input-field pl-9 py-2" />
        </div>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="input-field py-2 w-auto">
          <option value="">All Statuses</option>
          {PROJECT_STATUSES.map((s) => <option key={s}>{s}</option>)}
        </select>
        <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className="input-field py-2 w-auto">
          <option value="">All Types</option>
          {PROJECT_TYPES.map((t) => <option key={t}>{t}</option>)}
        </select>
      </div>

      {loading ? (
        <div className="card"><SkeletonRows rows={6} /></div>
      ) : projects.length === 0 ? (
        <div className="card"><EmptyState title="No projects found" description="Create your first project to get started." /></div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {projects.map((p) => (
            <div
              key={p._id}
              onClick={() => navigate(`/projects/${p._id}`)}
              className="card p-5 hover:shadow-card-hover cursor-pointer transition-shadow flex flex-col justify-between"
            >
              <div>
                <div className="flex items-start justify-between gap-2 mb-2">
                  <div>
                    <span className="text-[11px] font-mono text-slate-400">{p.projectCode} · {p.projectType}</span>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white leading-snug">{p.name}</h3>
                  </div>
                  <Badge label={p.status} />
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 mb-4">{p.description || 'No description provided.'}</p>

                <div className="mb-3">
                  <div className="flex justify-between text-xs text-slate-500 mb-1">
                    <span>Progress ({p.taskCounts?.completed || 0}/{p.taskCounts?.total || 0} tasks)</span>
                    <Badge label={p.priority} />
                  </div>
                  <ProgressBar value={p.progressPercentage} />
                </div>
              </div>

              <div className="pt-3 mt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
                <div className="flex items-center -space-x-2">
                  {(p.teamMembers || []).slice(0, 4).map((m) => (
                    <Avatar key={m._id} name={m.fullName} src={m.profilePhoto} size="xs" />
                  ))}
                  {(p.teamMembers?.length || 0) > 4 && (
                    <span className="w-6 h-6 rounded-full bg-slate-200 dark:bg-slate-700 text-[10px] font-semibold flex items-center justify-center">+{p.teamMembers.length - 4}</span>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  {canAccessPayments && p.budget !== undefined && <span className="font-semibold text-slate-700 dark:text-slate-200">{formatCurrency(p.budget, p.currency)}</span>}
                  <span className="inline-flex items-center gap-1"><Calendar className="w-3.5 h-3.5" />{formatDate(p.expectedCompletionDate)}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={openModal} onClose={() => setOpenModal(false)} title="Create New Project" size="xl">
        <form onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label className="label-text">Project Name *</label>
            <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Smart BMS IoT Controller v2" className="input-field" />
          </div>
          <div className="sm:col-span-2">
            <label className="label-text">Description</label>
            <textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="input-field" />
          </div>
          <div>
            <label className="label-text">Project Type</label>
            <select value={form.projectType} onChange={(e) => setForm({ ...form, projectType: e.target.value })} className="input-field">
              {PROJECT_TYPES.map((t) => <option key={t}>{t}</option>)}
            </select>
          </div>
          <div>
            <label className="label-text">Department</label>
            <select value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} className="input-field">
              {DEPARTMENTS.map((d) => <option key={d}>{d}</option>)}
            </select>
          </div>
          <div>
            <label className="label-text">Client Name (Optional)</label>
            <input value={form.clientName} onChange={(e) => setForm({ ...form, clientName: e.target.value })} className="input-field" />
          </div>
          <div>
            <label className="label-text">Project Manager</label>
            <select value={form.projectManager} onChange={(e) => setForm({ ...form, projectManager: e.target.value })} className="input-field">
              <option value="">Select Manager</option>
              {users.filter((u) => u.role === 'admin' || u.role === 'manager').map((u) => (
                <option key={u._id} value={u._id}>{u.fullName} ({u.role})</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label-text">Start Date *</label>
            <input type="date" required value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} className="input-field" />
          </div>
          <div>
            <label className="label-text">Expected Completion Date *</label>
            <input type="date" required value={form.expectedCompletionDate} onChange={(e) => setForm({ ...form, expectedCompletionDate: e.target.value })} className="input-field" />
          </div>
          <div>
            <label className="label-text">Priority</label>
            <select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })} className="input-field">
              {PROJECT_PRIORITIES.map((p) => <option key={p}>{p}</option>)}
            </select>
          </div>
          <div>
            <label className="label-text">Status</label>
            <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className="input-field">
              {PROJECT_STATUSES.map((s) => <option key={s}>{s}</option>)}
            </select>
          </div>
          <div>
            <label className="label-text">Budget ({form.currency})</label>
            <input type="number" min="0" value={form.budget} onChange={(e) => setForm({ ...form, budget: e.target.value })} className="input-field" />
          </div>
          <div>
            <label className="label-text">Estimated Hours</label>
            <input type="number" min="0" value={form.estimatedHours} onChange={(e) => setForm({ ...form, estimatedHours: e.target.value })} className="input-field" />
          </div>
          <div className="sm:col-span-2">
            <label className="label-text">Technologies / Tools (comma separated)</label>
            <input value={form.technologies} onChange={(e) => setForm({ ...form, technologies: e.target.value })} placeholder="React, Node.js, ESP32, KiCad, MongoDB" className="input-field" />
          </div>
          <div className="sm:col-span-2">
            <label className="label-text flex items-center gap-1"><Users className="w-3.5 h-3.5" /> Assign Team Members</label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-36 overflow-y-auto p-2 rounded-xl border border-slate-200 dark:border-slate-700">
              {users.map((u) => (
                <label key={u._id} className="flex items-center gap-2 text-xs cursor-pointer p-1 rounded hover:bg-slate-50 dark:hover:bg-slate-800">
                  <input type="checkbox" checked={form.teamMembers.includes(u._id)} onChange={() => toggleMember(u._id)} className="accent-brand-600" />
                  <span className="truncate">{u.fullName}</span>
                </label>
              ))}
            </div>
          </div>
          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setOpenModal(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Create Project</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

