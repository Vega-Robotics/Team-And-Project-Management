import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  FolderKanban,
  CheckSquare,
  AlertTriangle,
  Clock,
  ClipboardList,
  CalendarOff,
  Wallet,
} from 'lucide-react';
import axiosClient from '../../api/axiosClient';
import { useAuth } from '../../context/AuthContext';
import AttendanceTimerWidget from '../../components/attendance/AttendanceTimerWidget';
import { StatCard, Badge, ProgressBar, PageHeader, SkeletonRows, EmptyState } from '../../components/common';
import { formatCurrency, formatDate } from '../../utils/formatters';

export default function MemberDashboardPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await axiosClient.get('/dashboard/member');
      setData(res.data.data);
    } catch (err) {
      toast.error(err.userMessage);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const s = data?.summary || {};

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Welcome back, ${user?.fullName?.split(' ')[0] || 'Member'}`}
        subtitle={`${user?.designation} · ${user?.department} · ${data?.todayKey || ''}`}
        actions={
          <>
            <button onClick={() => navigate('/daily-updates')} className="btn-primary">
              <ClipboardList className="w-4 h-4" /> Submit Daily Update
            </button>
            <button onClick={() => navigate('/leave')} className="btn-secondary">
              <CalendarOff className="w-4 h-4" /> Request Leave
            </button>
          </>
        }
      />

      <AttendanceTimerWidget onChanged={load} />

      {loading && !data ? (
        <SkeletonRows rows={5} />
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
            <StatCard title="My Assigned Projects" value={s.assignedProjects ?? 0} icon={FolderKanban} color="navy" onClick={() => navigate('/projects')} />
            <StatCard title="My Active Tasks" value={s.activeTasks ?? 0} subtitle={`${s.completedTasks ?? 0} completed`} icon={CheckSquare} color="brand" onClick={() => navigate('/tasks')} />
            <StatCard title="My Overdue Tasks" value={s.overdueTasks ?? 0} icon={AlertTriangle} color="red" onClick={() => navigate('/tasks?overdue=true')} />
            <StatCard title="Hours This Week" value={`${s.weeklyWorkingHours ?? 0}h`} subtitle={`Today: ${s.todayWorkingHours ?? 0}h`} icon={Clock} color="sky" onClick={() => navigate('/attendance')} />
            <StatCard title="Today's Update" value={s.dailyUpdateStatus || 'Not Submitted'} icon={ClipboardList} color={s.dailyUpdateStatus === 'Submitted' || s.dailyUpdateStatus === 'Reviewed' ? 'emerald' : 'amber'} onClick={() => navigate('/daily-updates')} />
            <StatCard title="Pending Leaves" value={s.pendingLeaveRequests ?? 0} icon={CalendarOff} color="amber" onClick={() => navigate('/leave')} />
            <StatCard title="Latest Payment" value={formatCurrency(s.latestPaymentAmount, s.currency)} subtitle={s.latestPaymentStatus} icon={Wallet} color="emerald" onClick={() => navigate('/payments')} />
            <StatCard title="Completed Tasks" value={s.completedTasks ?? 0} icon={CheckSquare} color="emerald" onClick={() => navigate('/tasks')} />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="card p-5">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">My Active Tasks</h3>
                <button onClick={() => navigate('/tasks')} className="text-xs font-medium text-brand-600 hover:underline">Open Tasks</button>
              </div>
              {data?.myTasks?.length ? (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {data.myTasks.map((t) => (
                    <div key={t._id} className="py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-slate-800 dark:text-slate-100 truncate">{t.title}</p>
                        <p className="text-[11px] text-slate-500">{t.project?.name} · Due {formatDate(t.dueDate)}</p>
                        <div className="mt-1.5 max-w-[180px]"><ProgressBar value={t.progressPercentage} /></div>
                      </div>
                      <Badge label={t.status} />
                    </div>
                  ))}
                </div>
              ) : <EmptyState title="No active tasks assigned" />}
            </div>

            <div className="card p-5">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">My Projects</h3>
                <button onClick={() => navigate('/projects')} className="text-xs font-medium text-brand-600 hover:underline">View all</button>
              </div>
              {data?.projects?.length ? (
                <div className="space-y-3">
                  {data.projects.map((p) => (
                    <div
                      key={p._id}
                      onClick={() => navigate(`/projects/${p._id}`)}
                      className="p-3.5 rounded-xl border border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer"
                    >
                      <div className="flex items-center justify-between mb-2">
                        <div>
                          <p className="text-sm font-semibold text-slate-800 dark:text-white">{p.name}</p>
                          <p className="text-[11px] text-slate-500">{p.projectCode} · {p.projectType}</p>
                        </div>
                        <Badge label={p.status} />
                      </div>
                      <ProgressBar value={p.progressPercentage} />
                    </div>
                  ))}
                </div>
              ) : <EmptyState title="No projects assigned yet" />}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

