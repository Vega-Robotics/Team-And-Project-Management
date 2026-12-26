import { useEffect, useState, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Plus, AlertCircle } from 'lucide-react';
import axiosClient from '../../api/axiosClient';
import { useAuth } from '../../context/AuthContext';
import { PageHeader, Badge, Modal, SkeletonRows, EmptyState } from '../../components/common';

export default function DailyUpdatesPage() {
  const { isAdminOrManager } = useAuth();
  const [params] = useSearchParams();
  const reportType = params.get('type') === 'weekly' ? 'weekly' : 'daily';

  const [updates, setUpdates] = useState([]);
  const [missingMembers, setMissingMembers] = useState([]);
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [openModal, setOpenModal] = useState(false);

  const [form, setForm] = useState({
    project: '', dateKey: new Date().toISOString().slice(0, 10), reportType,
    workCompletedToday: '', workInProgress: '', totalHours: 8, progressPercentage: 50,
    challengesFaced: '', reasonForPendingWork: '', supportRequired: '', planForTomorrow: '', deliverableLinks: '',
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await axiosClient.get(`/daily-updates?reportType=${reportType}`);
      setUpdates(res.data.data.updates || []);
      setMissingMembers(res.data.data.missingMembers || []);
    } catch (err) {
      toast.error(err.userMessage);
    } finally {
      setLoading(false);
    }
  }, [reportType]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    axiosClient.get('/projects?limit=100').then((r) => setProjects(r.data.data || [])).catch(() => {});
  }, []);

  const submitUpdate = async (submit) => {
    try {
      const res = await axiosClient.post('/daily-updates', { ...form, reportType, submit });
      toast.success(res.data.message);
      setOpenModal(false);
      load();
    } catch (err) {
      toast.error(err.userMessage);
    }
  };

  const reviewUpdate = async (id, decision) => {
    const adminComment = window.prompt('Enter optional review comment:') || '';
    try {
      await axiosClient.patch(`/daily-updates/${id}/review`, { decision, adminComment });
      toast.success('Update reviewed');
      load();
    } catch (err) {
      toast.error(err.userMessage);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title={reportType === 'weekly' ? 'Weekly Work Reports' : 'Daily Work Updates'}
        subtitle="Track progress, blockers, hours spent, and next steps"
        actions={
          <button onClick={() => setOpenModal(true)} className="btn-primary">
            <Plus className="w-4 h-4" /> New {reportType === 'weekly' ? 'Weekly Report' : 'Daily Update'}
          </button>
        }
      />

      {isAdminOrManager && reportType === 'daily' && missingMembers.length > 0 && (
        <div className="card p-4 bg-amber-50/70 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-amber-800 dark:text-amber-200">Missing Daily Updates Today ({missingMembers.length})</p>
              <p className="text-xs text-amber-700 dark:text-amber-300 mt-0.5">
                {missingMembers.map((m) => m.fullName).join(', ')}
              </p>
            </div>
          </div>
        </div>
      )}

      {loading ? <div className="card"><SkeletonRows rows={5} /></div> : updates.length === 0 ? (
        <div className="card"><EmptyState title="No updates submitted yet" /></div>
      ) : (
        <div className="space-y-4">
          {updates.map((up) => (
            <div key={up._id} className="card p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">{up.user?.fullName} · {up.project?.name}</h3>
                  <p className="text-xs text-slate-500">{up.dateKey} · {up.totalHours} hrs · Progress {up.progressPercentage}%</p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge label={up.status} />
                  {isAdminOrManager && up.status === 'Submitted' && (
                    <>
                      <button onClick={() => reviewUpdate(up._id, 'reviewed')} className="btn-secondary py-1 px-2.5 text-xs">Mark Reviewed</button>
                      <button onClick={() => reviewUpdate(up._id, 'changes_requested')} className="btn-secondary py-1 px-2.5 text-xs text-orange-600">Request Fix</button>
                    </>
                  )}
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                  <p className="font-semibold text-slate-500 mb-1">Work Completed</p>
                  <p className="text-slate-800 dark:text-slate-200 whitespace-pre-wrap">{up.workCompletedToday || '—'}</p>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                  <p className="font-semibold text-slate-500 mb-1">Plan for Tomorrow</p>
                  <p className="text-slate-800 dark:text-slate-200 whitespace-pre-wrap">{up.planForTomorrow || '—'}</p>
                </div>
                {(up.challengesFaced || up.supportRequired) && (
                  <div className="md:col-span-2 p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/30">
                    <p className="font-semibold text-amber-800 dark:text-amber-200">Challenges / Support Needed:</p>
                    <p className="text-amber-700 dark:text-amber-300">{up.challengesFaced} {up.supportRequired ? `| Support: ${up.supportRequired}` : ''}</p>
                  </div>
                )}
                {up.adminComment && (
                  <div className="md:col-span-2 p-2.5 rounded-xl bg-brand-50 dark:bg-brand-950/30 text-brand-800 dark:text-brand-200">
                    <strong>Manager Comment:</strong> {up.adminComment}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={openModal} onClose={() => setOpenModal(false)} title={`Submit ${reportType === 'weekly' ? 'Weekly Report' : 'Daily Update'}`} size="lg">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="label-text">Project *</label>
            <select value={form.project} onChange={(e) => setForm({ ...form, project: e.target.value })} className="input-field">
              <option value="">Select Assigned Project</option>
              {projects.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}
            </select>
          </div>
          <div>
            <label className="label-text">Date *</label>
            <input type="date" value={form.dateKey} onChange={(e) => setForm({ ...form, dateKey: e.target.value })} className="input-field" />
          </div>
          <div><label className="label-text">Total Hours</label><input type="number" step="0.5" min="0" value={form.totalHours} onChange={(e) => setForm({ ...form, totalHours: e.target.value })} className="input-field" /></div>
          <div><label className="label-text">Progress %</label><input type="number" min="0" max="100" value={form.progressPercentage} onChange={(e) => setForm({ ...form, progressPercentage: e.target.value })} className="input-field" /></div>
          <div className="sm:col-span-2"><label className="label-text">Work Completed *</label><textarea rows={3} value={form.workCompletedToday} onChange={(e) => setForm({ ...form, workCompletedToday: e.target.value })} className="input-field" /></div>
          <div className="sm:col-span-2"><label className="label-text">Still in Progress</label><textarea rows={2} value={form.workInProgress} onChange={(e) => setForm({ ...form, workInProgress: e.target.value })} className="input-field" /></div>
          <div><label className="label-text">Challenges / Blockers</label><textarea rows={2} value={form.challengesFaced} onChange={(e) => setForm({ ...form, challengesFaced: e.target.value })} className="input-field" /></div>
          <div><label className="label-text">Support Required from Admin</label><textarea rows={2} value={form.supportRequired} onChange={(e) => setForm({ ...form, supportRequired: e.target.value })} className="input-field" /></div>
          <div className="sm:col-span-2"><label className="label-text">Plan for Tomorrow / Next Week</label><textarea rows={2} value={form.planForTomorrow} onChange={(e) => setForm({ ...form, planForTomorrow: e.target.value })} className="input-field" /></div>
          <div className="sm:col-span-2 flex justify-end gap-2">
            <button type="button" onClick={() => submitUpdate(false)} className="btn-secondary">Save Draft</button>
            <button type="button" onClick={() => submitUpdate(true)} className="btn-primary">Submit Update</button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

