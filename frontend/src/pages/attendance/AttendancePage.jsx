import { useEffect, useState, useCallback } from 'react';
import toast from 'react-hot-toast';
import { Download, Edit3 } from 'lucide-react';
import axiosClient from '../../api/axiosClient';
import { useAuth } from '../../context/AuthContext';
import AttendanceTimerWidget from '../../components/attendance/AttendanceTimerWidget';
import { PageHeader, Badge, Modal, SkeletonRows, EmptyState } from '../../components/common';
import { formatTime, downloadBlob } from '../../utils/formatters';

export default function AttendancePage() {
  const { isAdmin, isAdminOrManager } = useAuth();
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [correctModal, setCorrectModal] = useState(null);
  const [reason, setReason] = useState('');
  const [reqCheckOut, setReqCheckOut] = useState('');
  const [statusVal, setStatusVal] = useState('Present');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (startDate) qs.set('startDate', startDate);
      if (endDate) qs.set('endDate', endDate);
      const res = await axiosClient.get(`/attendance?${qs.toString()}`);
      setRecords(res.data.data || []);
    } catch (err) {
      toast.error(err.userMessage);
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate]);

  useEffect(() => { load(); }, [load]);

  const exportCSV = async () => {
    try {
      const res = await axiosClient.get(`/attendance/export?startDate=${startDate}&endDate=${endDate}`, { responseType: 'blob' });
      downloadBlob(res.data, `attendance-${startDate || 'export'}.csv`);
      toast.success('Attendance exported');
    } catch (err) {
      toast.error(err.userMessage);
    }
  };

  const submitCorrection = async (e) => {
    e.preventDefault();
    try {
      if (isAdmin) {
        await axiosClient.patch(`/attendance/${correctModal._id}/correct`, {
          checkOutTime: reqCheckOut || undefined,
          status: statusVal,
          reason,
        });
      } else {
        await axiosClient.post(`/attendance/${correctModal._id}/correction-request`, {
          requestedCheckOut: reqCheckOut || undefined,
          reason,
        });
      }
      toast.success(isAdmin ? 'Attendance corrected' : 'Correction request submitted');
      setCorrectModal(null);
      setReason('');
      setReqCheckOut('');
      load();
    } catch (err) {
      toast.error(err.userMessage);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Attendance & Working Hours"
        subtitle="Live check-in/out tracking, break management, and correction history (IST)"
        actions={
          <button onClick={exportCSV} className="btn-secondary">
            <Download className="w-4 h-4" /> Export CSV
          </button>
        }
      />

      <AttendanceTimerWidget onChanged={load} />

      <div className="card p-4 flex flex-wrap items-center gap-3">
        <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="input-field py-2 w-auto" />
        <span className="text-xs text-slate-400">to</span>
        <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="input-field py-2 w-auto" />
        <button onClick={() => { setStartDate(''); setEndDate(''); }} className="btn-secondary py-2 text-xs">Reset</button>
      </div>

      <div className="card overflow-hidden">
        {loading ? <SkeletonRows rows={6} /> : records.length === 0 ? <EmptyState title="No attendance records found" /> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs uppercase text-slate-500">
                <tr>
                  <th className="text-left px-4 py-3">Date</th>
                  {isAdminOrManager && <th className="text-left px-4 py-3">Member</th>}
                  <th className="text-left px-4 py-3">Check In</th>
                  <th className="text-left px-4 py-3">Check Out</th>
                  <th className="text-left px-4 py-3">Break</th>
                  <th className="text-left px-4 py-3">Total Hrs</th>
                  <th className="text-left px-4 py-3">Mode</th>
                  <th className="text-left px-4 py-3">Status</th>
                  <th className="text-right px-4 py-3">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {records.map((r) => (
                  <tr key={r._id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                    <td className="px-4 py-3 font-medium">{r.dateKey}</td>
                    {isAdminOrManager && <td className="px-4 py-3">{r.user?.fullName}<p className="text-xs text-slate-400">{r.user?.employeeId}</p></td>}
                    <td className="px-4 py-3 text-xs">{r.checkInTime ? formatTime(r.checkInTime) : '—'}</td>
                    <td className="px-4 py-3 text-xs">{r.checkOutTime ? formatTime(r.checkOutTime) : '—'}</td>
                    <td className="px-4 py-3 text-xs">{r.breakDurationMinutes || 0}m</td>
                    <td className="px-4 py-3 font-semibold">{r.totalWorkingHours || 0}h</td>
                    <td className="px-4 py-3 text-xs">{r.workMode}</td>
                    <td className="px-4 py-3"><Badge label={r.status} /></td>
                    <td className="px-4 py-3 text-right">
                      <button onClick={() => setCorrectModal(r)} className="inline-flex items-center gap-1 text-xs font-medium text-brand-600 hover:underline">
                        <Edit3 className="w-3.5 h-3.5" /> {isAdmin ? 'Correct' : 'Request Fix'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal open={Boolean(correctModal)} onClose={() => setCorrectModal(null)} title={isAdmin ? 'Admin Attendance Correction' : 'Request Attendance Correction'} size="md">
        <form onSubmit={submitCorrection} className="space-y-4">
          <p className="text-xs text-slate-500">Date: <strong>{correctModal?.dateKey}</strong></p>
          <div>
            <label className="label-text">Corrected Check-Out Time</label>
            <input type="datetime-local" value={reqCheckOut} onChange={(e) => setReqCheckOut(e.target.value)} className="input-field" />
          </div>
          {isAdmin && (
            <div>
              <label className="label-text">Status</label>
              <select value={statusVal} onChange={(e) => setStatusVal(e.target.value)} className="input-field">
                {['Present', 'Half Day', 'Absent', 'On Leave'].map((s) => <option key={s}>{s}</option>)}
              </select>
            </div>
          )}
          <div>
            <label className="label-text">Reason *</label>
            <textarea required rows={3} value={reason} onChange={(e) => setReason(e.target.value)} className="input-field" placeholder="Explain correction reason..." />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCorrectModal(null)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Submit</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

