import { useEffect, useState, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Plus, Columns3, List, CalendarDays, Search, CheckCircle2, RotateCcw, Send } from 'lucide-react';
import axiosClient from '../../api/axiosClient';
import { useAuth } from '../../context/AuthContext';
import { useDebounce } from '../../hooks/useDebounce';
import { PageHeader, Badge, Avatar, ProgressBar, Modal, SkeletonRows, EmptyState } from '../../components/common';
import { TASK_STATUSES, TASK_PRIORITIES } from '../../utils/constants';
import { formatDate } from '../../utils/formatters';

const KANBAN_COLS = ['To Do', 'In Progress', 'In Review', 'Blocked', 'Completed'];

export default function TasksPage() {
  const { isAdminOrManager } = useAuth();
  const [params] = useSearchParams();
  const [view, setView] = useState('kanban');
  const [tasks, setTasks] = useState([]);
  const [projects, setProjects] = useState([]);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search);
  const [projectFilter, setProjectFilter] = useState(params.get('project') || '');
  const [statusFilter, setStatusFilter] = useState('');
  const [overdueOnly, setOverdueOnly] = useState(params.get('overdue') === 'true');

  const [createOpen, setCreateOpen] = useState(params.get('new') === '1');
  const [selectedTask, setSelectedTask] = useState(null);
  const [taskDetail, setTaskDetail] = useState(null);
  const [commentText, setCommentText] = useState('');
  const [blockerModal, setBlockerModal] = useState(null);
  const [blockerReason, setBlockerReason] = useState('');
  const [reviewNote, setReviewNote] = useState('');

  const [form, setForm] = useState({
    title: '', description: '', project: params.get('project') || '', assignees: [],
    dueDate: '', estimatedHours: 4, priority: 'Medium', status: 'To Do', tags: '',
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ limit: '200' });
      if (debouncedSearch) qs.set('search', debouncedSearch);
      if (projectFilter) qs.set('project', projectFilter);
      if (statusFilter) qs.set('status', statusFilter);
      if (overdueOnly) qs.set('overdue', 'true');
      const res = await axiosClient.get(`/tasks?${qs.toString()}`);
      setTasks(res.data.data || []);
    } catch (err) {
      toast.error(err.userMessage);
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, projectFilter, statusFilter, overdueOnly]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    axiosClient.get('/projects?limit=100').then((r) => setProjects(r.data.data || [])).catch(() => {});
    axiosClient.get('/users?limit=100').then((r) => setUsers(r.data.data || [])).catch(() => {});
  }, []);

  const openDetail = async (task) => {
    setSelectedTask(task);
    try {
      const res = await axiosClient.get(`/tasks/${task._id}`);
      setTaskDetail(res.data.data);
    } catch (err) {
      toast.error(err.userMessage);
    }
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    try {
      await axiosClient.post('/tasks', form);
      toast.success('Task created and assigned');
      setCreateOpen(false);
      setForm({ title: '', description: '', project: '', assignees: [], dueDate: '', estimatedHours: 4, priority: 'Medium', status: 'To Do', tags: '' });
      load();
    } catch (err) {
      toast.error(err.userMessage);
    }
  };

  const updateTaskStatus = async (taskId, newStatus, extra = {}) => {
    if (newStatus === 'Blocked' && !extra.blockerReason) {
      setBlockerModal({ taskId, newStatus });
      return;
    }
    try {
      await axiosClient.put(`/tasks/${taskId}`, { status: newStatus, ...extra });
      toast.success(`Moved to ${newStatus}`);
      load();
      if (selectedTask?._id === taskId) {
        const res = await axiosClient.get(`/tasks/${taskId}`);
        setTaskDetail(res.data.data);
      }
    } catch (err) {
      toast.error(err.userMessage);
    }
  };

  const handleReview = async (decision) => {
    try {
      await axiosClient.post(`/tasks/${selectedTask._id}/review`, { decision, feedback: reviewNote });
      toast.success(decision === 'approve' ? 'Task approved!' : 'Changes requested');
      setReviewNote('');
      load();
      const res = await axiosClient.get(`/tasks/${selectedTask._id}`);
      setTaskDetail(res.data.data);
    } catch (err) {
      toast.error(err.userMessage);
    }
  };

  const handleComment = async (e) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    try {
      await axiosClient.post(`/tasks/${selectedTask._id}/comments`, { text: commentText });
      setCommentText('');
      const res = await axiosClient.get(`/tasks/${selectedTask._id}`);
      setTaskDetail(res.data.data);
    } catch (err) {
      toast.error(err.userMessage);
    }
  };

  const toggleAssignee = (uid) => {
    setForm((f) => ({
      ...f,
      assignees: f.assignees.includes(uid) ? f.assignees.filter((i) => i !== uid) : [...f.assignees, uid],
    }));
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Tasks"
        subtitle="Kanban workflow, list, and deadline tracking"
        actions={
          isAdminOrManager && (
            <button onClick={() => setCreateOpen(true)} className="btn-primary">
              <Plus className="w-4 h-4" /> New Task
            </button>
          )
        }
      />

      <div className="card p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search tasks..." className="input-field pl-9 py-2" />
        </div>
        <select value={projectFilter} onChange={(e) => setProjectFilter(e.target.value)} className="input-field py-2 w-auto">
          <option value="">All Projects</option>
          {projects.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}
        </select>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="input-field py-2 w-auto">
          <option value="">All Statuses</option>
          {TASK_STATUSES.map((s) => <option key={s}>{s}</option>)}
        </select>
        <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
          <input type="checkbox" checked={overdueOnly} onChange={(e) => setOverdueOnly(e.target.checked)} className="accent-red-600" />
          Overdue only
        </label>
        <div className="flex rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden">
          <button onClick={() => setView('kanban')} title="Kanban" className={`p-2 ${view === 'kanban' ? 'bg-brand-600 text-white' : 'bg-white dark:bg-slate-800 text-slate-500'}`}><Columns3 className="w-4 h-4" /></button>
          <button onClick={() => setView('list')} title="List" className={`p-2 ${view === 'list' ? 'bg-brand-600 text-white' : 'bg-white dark:bg-slate-800 text-slate-500'}`}><List className="w-4 h-4" /></button>
          <button onClick={() => setView('calendar')} title="Calendar" className={`p-2 ${view === 'calendar' ? 'bg-brand-600 text-white' : 'bg-white dark:bg-slate-800 text-slate-500'}`}><CalendarDays className="w-4 h-4" /></button>
        </div>
      </div>

      {loading ? (
        <div className="card"><SkeletonRows rows={6} /></div>
      ) : view === 'kanban' ? (
        <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-5 gap-4 overflow-x-auto pb-2">
          {KANBAN_COLS.map((col) => {
            const colTasks = tasks.filter((t) => t.status === col);
            return (
              <div
                key={col}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  const taskId = e.dataTransfer.getData('text/plain');
                  if (taskId) updateTaskStatus(taskId, col);
                }}
                className="bg-slate-100/80 dark:bg-slate-900/80 border border-slate-200/70 dark:border-slate-800 rounded-2xl p-3 min-h-[380px] flex flex-col"
              >
                <div className="flex items-center justify-between mb-3 px-1">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">{col}</h4>
                  <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300">{colTasks.length}</span>
                </div>
                <div className="space-y-2.5 flex-1">
                  {colTasks.map((t) => (
                    <div
                      key={t._id}
                      draggable
                      onDragStart={(e) => e.dataTransfer.setData('text/plain', t._id)}
                      onClick={() => openDetail(t)}
                      className="card p-3.5 cursor-pointer hover:shadow-card-hover transition-shadow"
                    >
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <span className="text-[10px] font-mono text-slate-400">{t.taskCode}</span>
                        <Badge label={t.priority} />
                      </div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-white leading-snug mb-1">{t.title}</p>
                      <p className="text-[11px] text-slate-500 mb-2 truncate">{t.project?.name}</p>
                      <ProgressBar value={t.progressPercentage} />
                      <div className="mt-2.5 flex items-center justify-between">
                        <div className="flex -space-x-1.5">
                          {(t.assignees || []).slice(0, 3).map((a) => (
                            <Avatar key={a._id} name={a.fullName} src={a.profilePhoto} size="xs" />
                          ))}
                        </div>
                        <span className={`text-[10px] font-medium ${new Date(t.dueDate) < new Date() && t.status !== 'Completed' ? 'text-red-600 font-bold' : 'text-slate-400'}`}>
                          {formatDate(t.dueDate)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      ) : view === 'list' ? (
        <div className="card overflow-hidden">
          {tasks.length === 0 ? <EmptyState title="No tasks found" /> : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="text-left px-4 py-3">Task</th>
                    <th className="text-left px-4 py-3">Project</th>
                    <th className="text-left px-4 py-3">Assignees</th>
                    <th className="text-left px-4 py-3">Due Date</th>
                    <th className="text-left px-4 py-3">Priority</th>
                    <th className="text-left px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {tasks.map((t) => (
                    <tr key={t._id} onClick={() => openDetail(t)} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer">
                      <td className="px-4 py-3"><p className="font-semibold">{t.title}</p><p className="text-xs text-slate-400">{t.taskCode}</p></td>
                      <td className="px-4 py-3 text-xs">{t.project?.name}</td>
                      <td className="px-4 py-3 text-xs">{(t.assignees || []).map((a) => a.fullName).join(', ')}</td>
                      <td className="px-4 py-3 text-xs">{formatDate(t.dueDate)}</td>
                      <td className="px-4 py-3"><Badge label={t.priority} /></td>
                      <td className="px-4 py-3"><Badge label={t.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className="card p-5">
          <h3 className="text-sm font-semibold mb-4">Tasks by Due Date</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {tasks.sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate)).map((t) => (
              <div key={t._id} onClick={() => openDetail(t)} className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50">
                <p className="text-xs font-bold text-brand-600 mb-1">{formatDate(t.dueDate)}</p>
                <p className="text-sm font-semibold">{t.title}</p>
                <div className="flex justify-between mt-2"><span className="text-xs text-slate-500">{t.project?.name}</span><Badge label={t.status} /></div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Create Task Modal */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create & Assign Task" size="lg">
        <form onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2"><label className="label-text">Task Title *</label><input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="input-field" /></div>
          <div className="sm:col-span-2"><label className="label-text">Description</label><textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="input-field" /></div>
          <div>
            <label className="label-text">Project *</label>
            <select required value={form.project} onChange={(e) => setForm({ ...form, project: e.target.value })} className="input-field">
              <option value="">Select Project</option>
              {projects.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}
            </select>
          </div>
          <div><label className="label-text">Due Date *</label><input type="date" required value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} className="input-field" /></div>
          <div>
            <label className="label-text">Priority</label>
            <select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })} className="input-field">
              {TASK_PRIORITIES.map((p) => <option key={p}>{p}</option>)}
            </select>
          </div>
          <div><label className="label-text">Estimated Hours</label><input type="number" min="0" step="0.5" value={form.estimatedHours} onChange={(e) => setForm({ ...form, estimatedHours: e.target.value })} className="input-field" /></div>
          <div className="sm:col-span-2">
            <label className="label-text">Assign To</label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-32 overflow-y-auto p-2 border border-slate-200 dark:border-slate-700 rounded-xl">
              {users.map((u) => (
                <label key={u._id} className="flex items-center gap-2 text-xs cursor-pointer">
                  <input type="checkbox" checked={form.assignees.includes(u._id)} onChange={() => toggleAssignee(u._id)} className="accent-brand-600" />
                  <span className="truncate">{u.fullName}</span>
                </label>
              ))}
            </div>
          </div>
          <div className="sm:col-span-2 flex justify-end gap-2"><button type="button" onClick={() => setCreateOpen(false)} className="btn-secondary">Cancel</button><button type="submit" className="btn-primary">Create Task</button></div>
        </form>
      </Modal>

      {/* Blocker Reason Modal */}
      <Modal open={Boolean(blockerModal)} onClose={() => setBlockerModal(null)} title="Blocker Reason Required" size="sm">
        <p className="text-xs text-slate-500 mb-3">Please explain why this task is blocked or delayed.</p>
        <textarea rows={3} value={blockerReason} onChange={(e) => setBlockerReason(e.target.value)} className="input-field mb-4" placeholder="Waiting on PCB fabrication vendor..." />
        <div className="flex justify-end gap-2">
          <button onClick={() => setBlockerModal(null)} className="btn-secondary">Cancel</button>
          <button onClick={() => { updateTaskStatus(blockerModal.taskId, 'Blocked', { blockerReason }); setBlockerModal(null); setBlockerReason(''); }} className="btn-danger">Mark Blocked</button>
        </div>
      </Modal>

      {/* Task Detail Modal */}
      <Modal open={Boolean(selectedTask)} onClose={() => { setSelectedTask(null); setTaskDetail(null); }} title={selectedTask?.title || 'Task Details'} subtitle={selectedTask?.taskCode} size="xl">
        {!taskDetail ? <SkeletonRows rows={4} /> : (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-2 justify-between">
              <div className="flex items-center gap-2"><Badge label={taskDetail.task.status} /><Badge label={taskDetail.task.priority} /><Badge label={taskDetail.task.reviewStatus} /></div>
              <select
                value={taskDetail.task.status}
                onChange={(e) => updateTaskStatus(taskDetail.task._id, e.target.value)}
                className="input-field py-1.5 w-auto text-xs"
              >
                {TASK_STATUSES.map((s) => <option key={s}>{s}</option>)}
              </select>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300">{taskDetail.task.description || 'No description provided.'}</p>
            {taskDetail.task.blockerReason && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
                <strong>Blocker:</strong> {taskDetail.task.blockerReason}
              </div>
            )}

            {isAdminOrManager && taskDetail.task.status === 'In Review' && (
              <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 space-y-2.5">
                <p className="text-xs font-bold text-amber-800 dark:text-amber-200">Manager / Admin Review</p>
                <input value={reviewNote} onChange={(e) => setReviewNote(e.target.value)} placeholder="Optional feedback..." className="input-field py-2" />
                <div className="flex gap-2">
                  <button onClick={() => handleReview('approve')} className="btn-primary text-xs"><CheckCircle2 className="w-4 h-4" /> Approve Completion</button>
                  <button onClick={() => handleReview('changes_requested')} className="btn-secondary text-xs"><RotateCcw className="w-4 h-4" /> Request Changes</button>
                </div>
              </div>
            )}

            <div>
              <h4 className="text-xs font-bold uppercase text-slate-500 mb-2">Comments</h4>
              <div className="space-y-2 max-h-40 overflow-y-auto mb-3">
                {(taskDetail.task.comments || []).map((c) => (
                  <div key={c._id} className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 text-xs">
                    <span className="font-semibold">{c.author?.fullName}: </span>{c.text}
                  </div>
                ))}
              </div>
              <form onSubmit={handleComment} className="flex gap-2">
                <input value={commentText} onChange={(e) => setCommentText(e.target.value)} placeholder="Add a comment..." className="input-field py-2" />
                <button type="submit" className="btn-primary py-2"><Send className="w-4 h-4" /></button>
              </form>
            </div>

            <div>
              <h4 className="text-xs font-bold uppercase text-slate-500 mb-2">History</h4>
              <div className="space-y-1.5 text-xs text-slate-500 max-h-36 overflow-y-auto">
                {taskDetail.history.map((h) => (
                  <p key={h._id}><strong>{h.actor?.fullName}</strong> · {h.action} {h.newValue ? `→ ${JSON.stringify(h.newValue)}` : ''} <span className="text-slate-400">({formatDate(h.createdAt)})</span></p>
                ))}
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

