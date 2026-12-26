import { useEffect, useState, useCallback } from 'react';
import toast from 'react-hot-toast';
import { FileBarChart2, FileDown, Eye, Clock } from 'lucide-react';
import axiosClient from '../../api/axiosClient';
import { useAuth } from '../../context/AuthContext';
import { PageHeader, Badge, Modal, SkeletonRows, EmptyState, Tabs } from '../../components/common';
import { DEPARTMENTS } from '../../utils/constants';
import { formatDateTime, downloadBlob } from '../../utils/formatters';

export default function ReportsPage() {
  const { isAdmin, canAccessPayments, canApproveLeave } = useAuth();
  const [tab, setTab] = useState('reports');
  const [reports, setReports] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [projects, setProjects] = useState([]);
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [preview, setPreview] = useState(null);
  const [genOpen, setGenOpen] = useState(false);

  const [form, setForm] = useState({
    type: 'daily', periodStartKey: '', periodEndKey: '', project: '', member: '',
    department: '', includeFinancials: false, includeLeaveDetails: false, forceNew: false, emailTo: '',
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await axiosClient.get('/reports');
      setReports(res.data.data || []);
      if (isAdmin) {
        const jRes = await axiosClient.get('/reports/jobs');
        setJobs(jRes.data.data || []);
      }
    } catch (err) {
      toast.error(err.userMessage);
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    axiosClient.get('/projects?limit=100').then((r) => setProjects(r.data.data || [])).catch(() => {});
    axiosClient.get('/users?limit=100').then((r) => setMembers(r.data.data || [])).catch(() => {});
  }, []);

  const handleGenerate = async (e) => {
    e.preventDefault();
    try {
      const res = await axiosClient.post('/reports/generate', form);
      toast.success(res.data.message);
      setGenOpen(false);
      setPreview(res.data.data.report);
      load();
    } catch (err) {
      toast.error(err.userMessage);
    }
  };

  const handleExport = async (report, format) => {
    try {
      const res = await axiosClient.get(`/reports/${report._id}/export?format=${format}`, { responseType: 'blob' });
      downloadBlob(res.data, `${report.reportCode}.${format}`);
      toast.success(`Exported ${format.toUpperCase()}`);
    } catch (err) {
      toast.error(err.userMessage);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Automated Reports & Exports"
        subtitle="Deterministic daily, weekly, and monthly snapshots calculated from real MongoDB data"
        actions={
          <button onClick={() => setGenOpen(true)} className="btn-primary">
            <FileBarChart2 className="w-4 h-4" /> Generate Report
          </button>
        }
      />

      {isAdmin && (
        <Tabs
          tabs={[
            { key: 'reports', label: 'Generated Reports', count: reports.length },
            { key: 'jobs', label: 'Scheduled Job History', count: jobs.length },
          ]}
          active={tab}
          onChange={setTab}
        />
      )}

      {tab === 'reports' ? (
        <div className="card overflow-hidden">
          {loading ? <SkeletonRows rows={5} /> : reports.length === 0 ? (
            <EmptyState title="No reports generated yet" description="Generate a daily, weekly, or monthly report or wait for the scheduled job." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="text-left px-4 py-3">Report</th>
                    <th className="text-left px-4 py-3">Type</th>
                    <th className="text-left px-4 py-3">Period</th>
                    <th className="text-left px-4 py-3">Source</th>
                    <th className="text-left px-4 py-3">Generated At</th>
                    <th className="text-right px-4 py-3">Preview / Export</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {reports.map((r) => (
                    <tr key={r._id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900 dark:text-white">{r.title}</p>
                        <p className="text-xs font-mono text-slate-400">{r.reportCode}</p>
                      </td>
                      <td className="px-4 py-3 capitalize"><Badge label={r.type} /></td>
                      <td className="px-4 py-3 text-xs">{r.periodStartKey} → {r.periodEndKey}</td>
                      <td className="px-4 py-3 text-xs capitalize">{r.generationSource}</td>
                      <td className="px-4 py-3 text-xs">{formatDateTime(r.generatedAt)}</td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button onClick={() => setPreview(r)} className="btn-secondary py-1 px-2 text-xs"><Eye className="w-3.5 h-3.5" /> View</button>
                          <button onClick={() => handleExport(r, 'pdf')} className="btn-secondary py-1 px-2 text-xs"><FileDown className="w-3.5 h-3.5" /> PDF</button>
                          <button onClick={() => handleExport(r, 'xlsx')} className="btn-secondary py-1 px-2 text-xs">XLSX</button>
                          <button onClick={() => handleExport(r, 'csv')} className="btn-secondary py-1 px-2 text-xs">CSV</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className="card overflow-hidden">
          {jobs.length === 0 ? <EmptyState icon={Clock} title="No scheduled jobs executed yet" /> : (
            <table className="w-full text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs uppercase text-slate-500">
                <tr><th className="text-left px-4 py-3">Job</th><th className="text-left px-4 py-3">Run Key</th><th className="text-left px-4 py-3">Status</th><th className="text-left px-4 py-3">Started</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {jobs.map((j) => (
                  <tr key={j._id}>
                    <td className="px-4 py-3 font-medium">{j.jobName}</td>
                    <td className="px-4 py-3 font-mono text-xs">{j.runKey}</td>
                    <td className="px-4 py-3"><Badge label={j.status === 'completed' ? 'Completed' : j.status === 'failed' ? 'Blocked' : 'In Progress'} /></td>
                    <td className="px-4 py-3 text-xs">{formatDateTime(j.startedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Generate Modal */}
      <Modal open={genOpen} onClose={() => setGenOpen(false)} title="Generate Report Snapshot" size="lg">
        <form onSubmit={handleGenerate} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="label-text">Report Type</label>
            <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })} className="input-field">
              <option value="daily">Daily Report</option>
              <option value="weekly">Weekly Report</option>
              <option value="monthly">Monthly Report</option>
              <option value="custom">Custom Range</option>
            </select>
          </div>
          <div>
            <label className="label-text">Department</label>
            <select value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} className="input-field">
              <option value="">All Departments</option>
              {DEPARTMENTS.map((d) => <option key={d}>{d}</option>)}
            </select>
          </div>
          <div><label className="label-text">Start Date (Optional)</label><input type="date" value={form.periodStartKey} onChange={(e) => setForm({ ...form, periodStartKey: e.target.value })} className="input-field" /></div>
          <div><label className="label-text">End Date (Optional)</label><input type="date" value={form.periodEndKey} onChange={(e) => setForm({ ...form, periodEndKey: e.target.value })} className="input-field" /></div>
          <div>
            <label className="label-text">Project Filter</label>
            <select value={form.project} onChange={(e) => setForm({ ...form, project: e.target.value })} className="input-field">
              <option value="">All Projects</option>
              {projects.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}
            </select>
          </div>
          <div>
            <label className="label-text">Member Filter</label>
            <select value={form.member} onChange={(e) => setForm({ ...form, member: e.target.value })} className="input-field">
              <option value="">All Members</option>
              {members.map((m) => <option key={m._id} value={m._id}>{m.fullName}</option>)}
            </select>
          </div>
          {isAdmin && (
            <div className="sm:col-span-2">
              <label className="label-text">Email PDF Copy To (optional, comma separated)</label>
              <input value={form.emailTo} onChange={(e) => setForm({ ...form, emailTo: e.target.value })} placeholder="ceo@company.com" className="input-field" />
            </div>
          )}
          <div className="sm:col-span-2 flex flex-wrap gap-4 text-xs">
            {canAccessPayments && (
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={form.includeFinancials} onChange={(e) => setForm({ ...form, includeFinancials: e.target.checked })} className="accent-brand-600" />
                Include Financial Data
              </label>
            )}
            {canApproveLeave && (
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={form.includeLeaveDetails} onChange={(e) => setForm({ ...form, includeLeaveDetails: e.target.checked })} className="accent-brand-600" />
                Include Leave Summary
              </label>
            )}
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={form.forceNew} onChange={(e) => setForm({ ...form, forceNew: e.target.checked })} className="accent-brand-600" />
              Force new snapshot
            </label>
          </div>
          <div className="sm:col-span-2 flex justify-end gap-2">
            <button type="button" onClick={() => setGenOpen(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Generate</button>
          </div>
        </form>
      </Modal>

      {/* Preview Modal */}
      <Modal open={Boolean(preview)} onClose={() => setPreview(null)} title={preview?.title || 'Report Preview'} subtitle={preview?.reportCode} size="xl">
        {preview && (
          <div className="space-y-5 text-sm">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {Object.entries(preview.summary || {}).filter(([k]) => !['periodStartKey', 'periodEndKey'].includes(k)).map(([k, v]) => (
                <div key={k} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800">
                  <p className="text-[11px] text-slate-500 capitalize">{k.replace(/([A-Z])/g, ' $1')}</p>
                  <p className="text-lg font-bold text-slate-900 dark:text-white">{String(v)}</p>
                </div>
              ))}
            </div>
            <div>
              <h4 className="font-semibold mb-2">Project Progress</h4>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-800"><tr><th className="text-left p-2">Project</th><th className="text-left p-2">Progress</th><th className="text-left p-2">Tasks</th><th className="text-left p-2">Hours</th></tr></thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {(preview.sections?.projectProgress || []).map((p) => (
                      <tr key={p.projectCode}><td className="p-2 font-medium">{p.name}</td><td className="p-2">{p.progressPercentage}%</td><td className="p-2">{p.completedTasks}/{p.totalTasks}</td><td className="p-2">{p.hoursLogged}h</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            <div>
              <h4 className="font-semibold mb-2">Member Contributions</h4>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-800"><tr><th className="text-left p-2">Member</th><th className="text-left p-2">Hours</th><th className="text-left p-2">Att.</th><th className="text-left p-2">Done/Assigned</th><th className="text-left p-2">Updates</th></tr></thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {(preview.sections?.memberContributions || []).map((m) => (
                      <tr key={m.employeeId}><td className="p-2 font-medium">{m.fullName}</td><td className="p-2">{m.totalHours}h</td><td className="p-2">{m.attendanceDays}d</td><td className="p-2">{m.tasksCompleted}/{m.tasksAssigned}</td><td className="p-2">{m.updatesSubmitted}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => handleExport(preview, 'pdf')} className="btn-primary text-xs"><FileDown className="w-4 h-4" /> Download PDF</button>
              <button onClick={() => handleExport(preview, 'xlsx')} className="btn-secondary text-xs">Excel (.xlsx)</button>
              <button onClick={() => handleExport(preview, 'csv')} className="btn-secondary text-xs">CSV</button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

