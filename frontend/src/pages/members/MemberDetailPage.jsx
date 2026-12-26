import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ArrowLeft, Mail, Phone, Building2, Calendar } from 'lucide-react';
import axiosClient from '../../api/axiosClient';
import { useAuth } from '../../context/AuthContext';
import { Avatar, Badge, Tabs, ProgressBar, SkeletonRows, EmptyState } from '../../components/common';
import { formatCurrency, formatDate } from '../../utils/formatters';

export default function MemberDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { isAdmin } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('overview');

  const load = async () => {
    setLoading(true);
    try {
      const res = await axiosClient.get(`/users/${id}`);
      setData(res.data.data);
    } catch (err) {
      toast.error(err.userMessage);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, [id]);

  const togglePermission = async (key) => {
    try {
      const current = data.user.permissions || {};
      await axiosClient.put(`/users/${id}`, {
        permissions: { ...current, [key]: !current[key] },
      });
      toast.success('Permission updated');
      load();
    } catch (err) {
      toast.error(err.userMessage);
    }
  };

  if (loading) return <div className="card"><SkeletonRows rows={6} /></div>;
  if (!data?.user) return <EmptyState title="Member not found" />;

  const u = data.user;
  const tabs = [
    { key: 'overview', label: 'Overview' },
    { key: 'projects', label: 'Projects', count: data.projects.length },
    { key: 'tasks', label: 'Tasks', count: data.tasks.length },
    { key: 'attendance', label: 'Attendance', count: data.attendance.length },
    { key: 'reports', label: 'Reports', count: data.updates.length },
    { key: 'leave', label: 'Leave', count: data.leaves.length },
    { key: 'payments', label: 'Payments', count: data.payments.length },
    { key: 'documents', label: 'Documents', count: data.documents.length },
  ];

  return (
    <div className="space-y-5">
      <button onClick={() => navigate('/members')} className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-900 dark:hover:text-white">
        <ArrowLeft className="w-4 h-4" /> Back to Team Members
      </button>

      <div className="card p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Avatar name={u.fullName} src={u.profilePhoto} size="xl" />
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl font-bold text-slate-900 dark:text-white">{u.fullName}</h1>
              <Badge label={u.accountStatus} />
              <span className="text-xs px-2 py-0.5 rounded-full bg-navy-50 text-navy-700 font-semibold capitalize">{u.role}</span>
            </div>
            <p className="text-sm text-slate-500 mt-0.5">{u.designation} · {u.employeeId}</p>
            <div className="flex flex-wrap gap-4 mt-2 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1"><Mail className="w-3.5 h-3.5" />{u.email}</span>
              {u.phone && <span className="inline-flex items-center gap-1"><Phone className="w-3.5 h-3.5" />{u.phone}</span>}
              <span className="inline-flex items-center gap-1"><Building2 className="w-3.5 h-3.5" />{u.department}</span>
              <span className="inline-flex items-center gap-1"><Calendar className="w-3.5 h-3.5" />Joined {formatDate(u.joiningDate)}</span>
            </div>
          </div>
        </div>
      </div>

      <Tabs tabs={tabs} active={tab} onChange={setTab} />

      <div className="card p-5">
        {tab === 'overview' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-3 text-sm">
              <h3 className="font-semibold text-slate-900 dark:text-white">Employment Details</h3>
              <p><span className="text-slate-500">Employment Type:</span> {u.employmentType}</p>
              <p><span className="text-slate-500">Experience Level:</span> {u.experienceLevel}</p>
              <p><span className="text-slate-500">Weekly Capacity:</span> {u.weeklyCapacityHours} hours</p>
              <p><span className="text-slate-500">Availability:</span> <Badge label={u.availabilityStatus} /></p>
              <div>
                <span className="text-slate-500 block mb-1.5">Skills:</span>
                <div className="flex flex-wrap gap-1.5">
                  {(u.skills || []).map((sk) => (
                    <span key={sk} className="px-2.5 py-0.5 rounded-full bg-brand-50 text-brand-700 text-xs font-medium">{sk}</span>
                  ))}
                </div>
              </div>
            </div>

            {isAdmin && u.role === 'manager' && (
              <div>
                <h3 className="font-semibold text-slate-900 dark:text-white mb-3">Manager Permissions</h3>
                <div className="space-y-2.5">
                  {[
                    ['canAccessPayments', 'Access Payments & Finance'],
                    ['canApproveLeave', 'Approve Leave Requests'],
                    ['canManageProjects', 'Manage Assigned Projects'],
                    ['canManageTasks', 'Create & Assign Tasks'],
                    ['canViewOrgReports', 'View Organization Reports'],
                  ].map(([key, label]) => (
                    <label key={key} className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 cursor-pointer">
                      <span className="text-sm">{label}</span>
                      <input type="checkbox" checked={Boolean(u.permissions?.[key])} onChange={() => togglePermission(key)} className="w-4 h-4 accent-brand-600" />
                    </label>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {tab === 'projects' && (
          data.projects.length ? (
            <div className="space-y-3">
              {data.projects.map((p) => (
                <div key={p._id} onClick={() => navigate(`/projects/${p._id}`)} className="p-4 rounded-xl border border-slate-100 dark:border-slate-800 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <div className="flex items-center justify-between mb-2">
                    <p className="font-semibold">{p.name} <span className="text-xs text-slate-400">{p.projectCode}</span></p>
                    <Badge label={p.status} />
                  </div>
                  <ProgressBar value={p.progressPercentage} />
                </div>
              ))}
            </div>
          ) : <EmptyState title="No assigned projects" />
        )}

        {tab === 'tasks' && (
          data.tasks.length ? (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.tasks.map((t) => (
                <div key={t._id} className="py-3 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-medium">{t.title} <span className="text-xs text-slate-400">{t.taskCode}</span></p>
                    <p className="text-xs text-slate-500">{t.project?.name} · Due {formatDate(t.dueDate)}</p>
                  </div>
                  <Badge label={t.status} />
                </div>
              ))}
            </div>
          ) : <EmptyState title="No assigned tasks" />
        )}

        {tab === 'attendance' && (
          data.attendance.length ? (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-xs uppercase text-slate-500"><tr><th className="text-left py-2">Date</th><th className="text-left py-2">Mode</th><th className="text-left py-2">Hours</th><th className="text-left py-2">Status</th></tr></thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {data.attendance.map((a) => (
                    <tr key={a._id}><td className="py-2">{a.dateKey}</td><td>{a.workMode}</td><td>{a.totalWorkingHours}h</td><td><Badge label={a.status} /></td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <EmptyState title="No attendance history" />
        )}

        {tab === 'reports' && (
          data.updates.length ? (
            <div className="space-y-3">
              {data.updates.map((up) => (
                <div key={up._id} className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50">
                  <div className="flex justify-between mb-1"><p className="text-xs font-semibold">{up.dateKey} · {up.project?.name}</p><Badge label={up.status} /></div>
                  <p className="text-sm text-slate-700 dark:text-slate-200">{up.workCompletedToday || '—'}</p>
                </div>
              ))}
            </div>
          ) : <EmptyState title="No work updates submitted" />
        )}

        {tab === 'leave' && (
          data.leaves.length ? (
            <div className="space-y-2.5">
              {data.leaves.map((lv) => (
                <div key={lv._id} className="p-3 rounded-xl border border-slate-100 dark:border-slate-800 flex justify-between">
                  <div><p className="text-sm font-medium">{lv.leaveType} ({lv.totalDays}d)</p><p className="text-xs text-slate-500">{lv.startDateKey} to {lv.endDateKey}</p></div>
                  <Badge label={lv.status} />
                </div>
              ))}
            </div>
          ) : <EmptyState title="No leave records available" />
        )}

        {tab === 'payments' && (
          data.payments.length ? (
            <div className="space-y-2.5">
              {data.payments.map((p) => (
                <div key={p._id} className="p-3 rounded-xl border border-slate-100 dark:border-slate-800 flex justify-between items-center">
                  <div><p className="text-sm font-medium">{p.paymentCode} · {p.paymentPeriod}</p><p className="text-xs text-slate-500">{p.paymentType}</p></div>
                  <div className="text-right"><p className="text-sm font-bold">{formatCurrency(p.netPayableAmount, p.currency)}</p><Badge label={p.status} /></div>
                </div>
              ))}
            </div>
          ) : <EmptyState title="No payment records visible" />
        )}

        {tab === 'documents' && (
          data.documents.length ? (
            <div className="space-y-2">
              {data.documents.map((d) => (
                <div key={d._id} className="p-3 rounded-xl border border-slate-100 dark:border-slate-800 flex justify-between">
                  <div><p className="text-sm font-medium">{d.title}</p><p className="text-xs text-slate-500">{d.category} · v{d.currentVersion}</p></div>
                  <Badge label={d.approvalStatus} />
                </div>
              ))}
            </div>
          ) : <EmptyState title="No uploaded documents" />
        )}
      </div>
    </div>
  );
}

