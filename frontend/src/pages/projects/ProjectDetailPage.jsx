import { useEffect, useState, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ArrowLeft, Plus, Trash2, Archive } from 'lucide-react';
import axiosClient from '../../api/axiosClient';
import { useAuth } from '../../context/AuthContext';
import { Badge, Avatar, ProgressBar, Tabs, Modal, SkeletonRows, EmptyState } from '../../components/common';
import { formatDate, formatCurrency } from '../../utils/formatters';

export default function ProjectDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { isAdmin, isAdminOrManager, canAccessPayments } = useAuth();
  const [data, setData] = useState(null);
  const [allUsers, setAllUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('overview');

  const [msOpen, setMsOpen] = useState(false);
  const [msForm, setMsForm] = useState({ title: '', description: '', dueDate: '', weight: 1, status: 'Pending' });
  const [memOpen, setMemOpen] = useState(false);
  const [memForm, setMemForm] = useState({ userId: '', projectRole: 'Contributor', allocatedHoursPerWeek: 10 });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await axiosClient.get(`/projects/${id}`);
      setData(res.data.data);
    } catch (err) {
      toast.error(err.userMessage);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    if (isAdminOrManager) {
      axiosClient.get('/users?limit=100').then((r) => setAllUsers(r.data.data || [])).catch(() => {});
    }
  }, [isAdminOrManager]);

  const addMilestone = async (e) => {
    e.preventDefault();
    try {
      await axiosClient.post(`/projects/${id}/milestones`, msForm);
      toast.success('Milestone added');
      setMsOpen(false);
      setMsForm({ title: '', description: '', dueDate: '', weight: 1, status: 'Pending' });
      load();
    } catch (err) {
      toast.error(err.userMessage);
    }
  };

  const toggleMilestoneComplete = async (ms) => {
    try {
      await axiosClient.put(`/projects/${id}/milestones/${ms._id}`, {
        status: ms.status === 'Completed' ? 'In Progress' : 'Completed',
      });
      toast.success('Milestone updated');
      load();
    } catch (err) {
      toast.error(err.userMessage);
    }
  };

  const addMember = async (e) => {
    e.preventDefault();
    try {
      await axiosClient.post(`/projects/${id}/members`, memForm);
      toast.success('Member added to project');
      setMemOpen(false);
      load();
    } catch (err) {
      toast.error(err.userMessage);
    }
  };

  const removeMember = async (userId) => {
    try {
      await axiosClient.delete(`/projects/${id}/members/${userId}`);
      toast.success('Member removed');
      load();
    } catch (err) {
      toast.error(err.userMessage);
    }
  };

  const archiveProject = async () => {
    try {
      await axiosClient.patch(`/projects/${id}/archive`);
      toast.success('Project archived');
      navigate('/projects');
    } catch (err) {
      toast.error(err.userMessage);
    }
  };

  if (loading) return <div className="card"><SkeletonRows rows={7} /></div>;
  if (!data?.project) return <EmptyState title="Project not found" />;

  const p = data.project;
  const tabs = [
    { key: 'overview', label: 'Overview' },
    { key: 'team', label: 'Team', count: data.memberships.length },
    { key: 'tasks', label: 'Tasks', count: data.tasks.length },
    { key: 'milestones', label: 'Milestones', count: data.milestones.length },
    { key: 'time', label: 'Time & Attendance', count: data.timeLogs.length },
    { key: 'updates', label: 'Daily Updates', count: data.updates.length },
    { key: 'documents', label: 'Documents', count: data.documents.length },
    ...(canAccessPayments ? [{ key: 'budget', label: 'Budget & Payments', count: data.payments.length }] : []),
    { key: 'activity', label: 'Activity', count: data.activity.length },
  ];

  return (
    <div className="space-y-5">
      <button onClick={() => navigate('/projects')} className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-900">
        <ArrowLeft className="w-4 h-4" /> Back to Projects
      </button>

      <div className="card p-6">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
          <div className="flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-mono text-slate-400">{p.projectCode}</span>
              <Badge label={p.status} />
              <Badge label={p.priority} />
              <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800">{p.projectType}</span>
            </div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white mt-1.5">{p.name}</h1>
            <p className="text-sm text-slate-500 mt-1 max-w-3xl">{p.description}</p>
            <div className="mt-4 max-w-md">
              <div className="flex justify-between text-xs text-slate-500 mb-1">
                <span>Calculated Progress ({p.progressMode === 'weighted_milestones' ? 'Weighted Milestones' : 'Tasks'})</span>
                <span>{p.actualHours}h / {p.estimatedHours}h</span>
              </div>
              <ProgressBar value={p.progressPercentage} />
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {isAdminOrManager && (
              <button onClick={() => navigate(`/tasks?project=${p._id}&new=1`)} className="btn-primary">
                <Plus className="w-4 h-4" /> Add Task
              </button>
            )}
            {isAdmin && (
              <button onClick={archiveProject} className="btn-secondary text-red-600">
                <Archive className="w-4 h-4" /> Archive
              </button>
            )}
          </div>
        </div>
      </div>

      <Tabs tabs={tabs} active={tab} onChange={setTab} />

      <div className="card p-5">
        {tab === 'overview' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-sm">
            <div className="space-y-2.5">
              <h3 className="font-semibold text-slate-900 dark:text-white">Project Details</h3>
              <p><span className="text-slate-500">Department:</span> {p.department}</p>
              <p><span className="text-slate-500">Client:</span> {p.clientName || 'Internal'}</p>
              <p><span className="text-slate-500">Project Manager:</span> {p.projectManager?.fullName || 'Unassigned'}</p>
              <p><span className="text-slate-500">Start Date:</span> {formatDate(p.startDate)}</p>
              <p><span className="text-slate-500">Target Completion:</span> {formatDate(p.expectedCompletionDate)}</p>
              {canAccessPayments && <p><span className="text-slate-500">Budget:</span> <strong>{formatCurrency(p.budget, p.currency)}</strong></p>}
            </div>
            <div className="space-y-3">
              <div>
                <h4 className="font-semibold text-slate-900 dark:text-white mb-1.5">Technologies &amp; Tools</h4>
                <div className="flex flex-wrap gap-1.5">
                  {(p.technologies || []).length ? p.technologies.map((t) => (
                    <span key={t} className="px-2.5 py-0.5 rounded-full bg-brand-50 text-brand-700 text-xs font-medium">{t}</span>
                  )) : <span className="text-xs text-slate-400">None listed</span>}
                </div>
              </div>
              {p.requirements && <div><h4 className="font-semibold mb-1">Requirements</h4><p className="text-xs text-slate-600 dark:text-slate-300 whitespace-pre-wrap">{p.requirements}</p></div>}
              {p.risksAndDependencies && <div><h4 className="font-semibold mb-1">Risks &amp; Dependencies</h4><p className="text-xs text-slate-600 dark:text-slate-300 whitespace-pre-wrap">{p.risksAndDependencies}</p></div>}
            </div>
          </div>
        )}

        {tab === 'team' && (
          <div>
            {isAdminOrManager && (
              <div className="flex justify-end mb-4">
                <button onClick={() => setMemOpen(true)} className="btn-primary text-xs"><Plus className="w-4 h-4" /> Add Member</button>
              </div>
            )}
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.memberships.map((m) => (
                <div key={m._id} className="py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <Avatar name={m.user?.fullName} src={m.user?.profilePhoto} size="sm" />
                    <div>
                      <p className="text-sm font-semibold">{m.user?.fullName}</p>
                      <p className="text-xs text-slate-500">{m.projectRole} · {m.user?.designation} · {m.allocatedHoursPerWeek}h/wk</p>
                    </div>
                  </div>
                  {isAdminOrManager && (
                    <button onClick={() => removeMember(m.user?._id)} className="p-1.5 rounded-lg text-red-500 hover:bg-red-50"><Trash2 className="w-4 h-4" /></button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'tasks' && (
          data.tasks.length ? (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.tasks.map((t) => (
                <div key={t._id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">{t.title} <span className="text-xs text-slate-400">{t.taskCode}</span></p>
                    <p className="text-xs text-slate-500">Due {formatDate(t.dueDate)} · {(t.assignees || []).map((a) => a.fullName).join(', ')}</p>
                  </div>
                  <div className="flex items-center gap-2"><Badge label={t.priority} /><Badge label={t.status} /></div>
                </div>
              ))}
            </div>
          ) : <EmptyState title="No tasks in this project yet" />
        )}

        {tab === 'milestones' && (
          <div>
            {isAdminOrManager && (
              <div className="flex justify-end mb-4">
                <button onClick={() => setMsOpen(true)} className="btn-primary text-xs"><Plus className="w-4 h-4" /> Add Milestone</button>
              </div>
            )}
            {data.milestones.length ? (
              <div className="space-y-2.5">
                {data.milestones.map((ms) => (
                  <div key={ms._id} className="p-3.5 rounded-xl border border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold">{ms.title}</p>
                      <p className="text-xs text-slate-500">Due {formatDate(ms.dueDate)} · Weight {ms.weight}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge label={ms.status} />
                      {isAdminOrManager && (
                        <button onClick={() => toggleMilestoneComplete(ms)} className="btn-secondary py-1 px-2.5 text-xs">
                          {ms.status === 'Completed' ? 'Reopen' : 'Mark Done'}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : <EmptyState title="No milestones defined" />}
          </div>
        )}

        {tab === 'time' && (
          data.timeLogs.length ? (
            <table className="w-full text-sm">
              <thead className="text-xs uppercase text-slate-500"><tr><th className="text-left py-2">Date</th><th className="text-left py-2">Member</th><th className="text-left py-2">Task</th><th className="text-left py-2">Hours</th><th className="text-left py-2">Note</th></tr></thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.timeLogs.map((l) => (
                  <tr key={l._id}><td className="py-2">{l.dateKey}</td><td>{l.user?.fullName}</td><td>{l.task?.taskCode || '—'}</td><td className="font-semibold">{l.hours}h</td><td className="text-xs text-slate-500">{l.description}</td></tr>
                ))}
              </tbody>
            </table>
          ) : <EmptyState title="No time logs recorded" />
        )}

        {tab === 'updates' && (
          data.updates.length ? (
            <div className="space-y-3">
              {data.updates.map((up) => (
                <div key={up._id} className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50">
                  <div className="flex justify-between mb-1"><span className="text-xs font-semibold">{up.user?.fullName} · {up.dateKey}</span><Badge label={up.status} /></div>
                  <p className="text-sm">{up.workCompletedToday}</p>
                </div>
              ))}
            </div>
          ) : <EmptyState title="No daily updates submitted for this project" />
        )}

        {tab === 'documents' && (
          data.documents.length ? (
            <div className="space-y-2">
              {data.documents.map((d) => (
                <div key={d._id} className="p-3 rounded-xl border border-slate-100 dark:border-slate-800 flex justify-between">
                  <div><p className="text-sm font-medium">{d.title}</p><p className="text-xs text-slate-500">{d.category} · v{d.currentVersion} · by {d.uploadedBy?.fullName}</p></div>
                  <Badge label={d.approvalStatus} />
                </div>
              ))}
            </div>
          ) : <EmptyState title="No project documents yet" />
        )}

        {tab === 'budget' && canAccessPayments && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800"><p className="text-xs text-slate-500">Allocated Budget</p><p className="text-lg font-bold">{formatCurrency(p.budget, p.currency)}</p></div>
              <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40"><p className="text-xs text-emerald-700">Paid Expenditure</p><p className="text-lg font-bold text-emerald-700">{formatCurrency(data.payments.reduce((s, x) => s + (x.amountPaid || 0), 0), p.currency)}</p></div>
              <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/40"><p className="text-xs text-amber-700">Outstanding</p><p className="text-lg font-bold text-amber-700">{formatCurrency(data.payments.reduce((s, x) => s + (x.outstandingAmount || 0), 0), p.currency)}</p></div>
            </div>
            {data.payments.map((pay) => (
              <div key={pay._id} className="p-3 rounded-xl border border-slate-100 dark:border-slate-800 flex justify-between items-center">
                <div><p className="text-sm font-medium">{pay.user?.fullName} · {pay.paymentPeriod}</p><p className="text-xs text-slate-500">{pay.paymentCode} · {pay.paymentType}</p></div>
                <div className="text-right"><p className="font-bold text-sm">{formatCurrency(pay.netPayableAmount, pay.currency)}</p><Badge label={pay.status} /></div>
              </div>
            ))}
          </div>
        )}

        {tab === 'activity' && (
          data.activity.length ? (
            <div className="space-y-2.5 text-sm">
              {data.activity.map((act) => (
                <div key={act._id} className="flex justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-2">
                  <span><strong>{act.actorName}</strong> {act.description}</span>
                  <span className="text-xs text-slate-400 shrink-0">{formatDate(act.createdAt)}</span>
                </div>
              ))}
            </div>
          ) : <EmptyState title="No recorded activity" />
        )}
      </div>

      <Modal open={msOpen} onClose={() => setMsOpen(false)} title="Add Project Milestone" size="md">
        <form onSubmit={addMilestone} className="space-y-4">
          <div><label className="label-text">Title *</label><input required value={msForm.title} onChange={(e) => setMsForm({ ...msForm, title: e.target.value })} className="input-field" /></div>
          <div><label className="label-text">Description</label><textarea rows={2} value={msForm.description} onChange={(e) => setMsForm({ ...msForm, description: e.target.value })} className="input-field" /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="label-text">Due Date *</label><input type="date" required value={msForm.dueDate} onChange={(e) => setMsForm({ ...msForm, dueDate: e.target.value })} className="input-field" /></div>
            <div><label className="label-text">Weight</label><input type="number" step="0.1" min="0.1" value={msForm.weight} onChange={(e) => setMsForm({ ...msForm, weight: e.target.value })} className="input-field" /></div>
          </div>
          <div className="flex justify-end gap-2"><button type="button" onClick={() => setMsOpen(false)} className="btn-secondary">Cancel</button><button type="submit" className="btn-primary">Add Milestone</button></div>
        </form>
      </Modal>

      <Modal open={memOpen} onClose={() => setMemOpen(false)} title="Add Member to Project" size="md">
        <form onSubmit={addMember} className="space-y-4">
          <div>
            <label className="label-text">Team Member *</label>
            <select required value={memForm.userId} onChange={(e) => setMemForm({ ...memForm, userId: e.target.value })} className="input-field">
              <option value="">Select Member</option>
              {allUsers.map((u) => <option key={u._id} value={u._id}>{u.fullName} ({u.designation})</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="label-text">Project Role</label><input value={memForm.projectRole} onChange={(e) => setMemForm({ ...memForm, projectRole: e.target.value })} className="input-field" /></div>
            <div><label className="label-text">Hours / Week</label><input type="number" value={memForm.allocatedHoursPerWeek} onChange={(e) => setMemForm({ ...memForm, allocatedHoursPerWeek: e.target.value })} className="input-field" /></div>
          </div>
          <div className="flex justify-end gap-2"><button type="button" onClick={() => setMemOpen(false)} className="btn-secondary">Cancel</button><button type="submit" className="btn-primary">Add</button></div>
        </form>
      </Modal>
    </div>
  );
}

