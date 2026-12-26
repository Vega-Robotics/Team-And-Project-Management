import { useEffect, useState, useCallback } from 'react';
import toast from 'react-hot-toast';
import { Plus, CheckCircle2, XCircle, Lock } from 'lucide-react';
import axiosClient from '../../api/axiosClient';
import { useAuth } from '../../context/AuthContext';
import { PageHeader, Badge, Modal, SkeletonRows, EmptyState } from '../../components/common';
import { LEAVE_TYPES } from '../../utils/constants';

export default function LeavePage() {
  const { canApproveLeave } = useAuth();
  const [leaves, setLeaves] = useState([]);
  const [balances, setBalances] = useState({});
  const [loading, setLoading] = useState(true);
  const [openModal, setOpenModal] = useState(false);

  const [form, setForm] = useState({
    leaveType: 'Casual', startDateKey: '', endDateKey: '', durationType: 'Full Day', reason: '', handoverNotes: '',
  });
  const [file, setFile] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await axiosClient.get('/leave-requests');
      setLeaves(res.data.data.leaves || []);
      setBalances(res.data.data.leaveBalances || {});
    } catch (err) {
      toast.error(err.userMessage);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => fd.append(k, v));
      if (file) fd.append('attachment', file);
      await axiosClient.post('/leave-requests', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      toast.success('Leave request submitted privately to admin');
      setOpenModal(false);
      setForm({ leaveType: 'Casual', startDateKey: '', endDateKey: '', durationType: 'Full Day', reason: '', handoverNotes: '' });
      setFile(null);
      load();
    } catch (err) {
      toast.error(err.userMessage);
    }
  };

  const review = async (id, decision) => {
    const adminResponse = window.prompt(`Optional note for ${decision.toLowerCase()}:`) || '';
    try {
      await axiosClient.patch(`/leave-requests/${id}/review`, { decision, adminResponse });
      toast.success(`Leave ${decision.toLowerCase()}`);
      load();
    } catch (err) {
      toast.error(err.userMessage);
    }
  };

  const cancel = async (id) => {
    try {
      await axiosClient.patch(`/leave-requests/${id}/cancel`);
      toast.success('Leave request cancelled');
      load();
    } catch (err) {
      toast.error(err.userMessage);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Private Leave Management"
        subtitle="Leave requests and reasons are strictly private between the member and admin"
        actions={
          <button onClick={() => setOpenModal(true)} className="btn-primary">
            <Plus className="w-4 h-4" /> Request Leave
          </button>
        }
      />

      {/* Leave Balances */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {LEAVE_TYPES.map((lt) => (
          <div key={lt} className="card p-3.5 text-center">
            <p className="text-[11px] font-medium text-slate-500">{lt}</p>
            <p className="text-xl font-bold text-slate-900 dark:text-white mt-0.5">{lt === 'Unpaid' ? '∞' : balances[lt] ?? 0}</p>
            <p className="text-[10px] text-slate-400">days left</p>
          </div>
        ))}
      </div>

      <div className="card p-3 bg-navy-50/70 dark:bg-navy-950/40 border-navy-200 dark:border-navy-900 flex items-center gap-2 text-xs text-navy-800 dark:text-navy-200">
        <Lock className="w-4 h-4 shrink-0" />
        <span>Privacy enforced on the backend: other team members cannot view your leave requests, reasons, or attachments.</span>
      </div>

      <div className="card overflow-hidden">
        {loading ? <SkeletonRows rows={5} /> : leaves.length === 0 ? <EmptyState title="No leave requests" /> : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {leaves.map((lv) => (
              <div key={lv._id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-sm text-slate-900 dark:text-white">
                      {lv.user?.fullName} — {lv.leaveType} ({lv.totalDays}d · {lv.durationType})
                    </span>
                    <Badge label={lv.status} />
                  </div>
                  <p className="text-xs text-slate-500">{lv.startDateKey} to {lv.endDateKey}</p>
                  <p className="text-xs text-slate-700 dark:text-slate-300"><strong>Reason:</strong> {lv.reason}</p>
                  {lv.handoverNotes && <p className="text-xs text-slate-500"><strong>Handover:</strong> {lv.handoverNotes}</p>}
                  {lv.adminResponse && <p className="text-xs text-brand-700 dark:text-brand-400"><strong>Admin Note:</strong> {lv.adminResponse}</p>}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {canApproveLeave && lv.status === 'Pending' && (
                    <>
                      <button onClick={() => review(lv._id, 'Approved')} className="btn-primary py-1.5 px-3 text-xs"><CheckCircle2 className="w-3.5 h-3.5" /> Approve</button>
                      <button onClick={() => review(lv._id, 'Rejected')} className="btn-danger py-1.5 px-3 text-xs"><XCircle className="w-3.5 h-3.5" /> Reject</button>
                    </>
                  )}
                  {!canApproveLeave && lv.status === 'Pending' && (
                    <button onClick={() => cancel(lv._id)} className="btn-secondary py-1.5 px-3 text-xs">Cancel</button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <Modal open={openModal} onClose={() => setOpenModal(false)} title="Submit Private Leave Request" size="md">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label-text">Leave Type</label>
              <select value={form.leaveType} onChange={(e) => setForm({ ...form, leaveType: e.target.value })} className="input-field">
                {LEAVE_TYPES.map((t) => <option key={t}>{t}</option>)}
              </select>
            </div>
            <div>
              <label className="label-text">Duration</label>
              <select value={form.durationType} onChange={(e) => setForm({ ...form, durationType: e.target.value })} className="input-field">
                <option value="Full Day">Full Day</option>
                <option value="Half Day">Half Day</option>
              </select>
            </div>
            <div><label className="label-text">Start Date *</label><input type="date" required value={form.startDateKey} onChange={(e) => setForm({ ...form, startDateKey: e.target.value })} className="input-field" /></div>
            <div><label className="label-text">End Date *</label><input type="date" required value={form.endDateKey} onChange={(e) => setForm({ ...form, endDateKey: e.target.value })} className="input-field" /></div>
          </div>
          <div><label className="label-text">Reason *</label><textarea required rows={3} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} className="input-field" /></div>
          <div><label className="label-text">Handover Notes</label><textarea rows={2} value={form.handoverNotes} onChange={(e) => setForm({ ...form, handoverNotes: e.target.value })} className="input-field" placeholder="Coverage & pending tasks..." /></div>
          <div><label className="label-text">Attachment (Optional)</label><input type="file" onChange={(e) => setFile(e.target.files?.[0] || null)} className="input-field text-xs" /></div>
          <div className="flex justify-end gap-2"><button type="button" onClick={() => setOpenModal(false)} className="btn-secondary">Cancel</button><button type="submit" className="btn-primary">Submit Privately</button></div>
        </form>
      </Modal>
    </div>
  );
}

