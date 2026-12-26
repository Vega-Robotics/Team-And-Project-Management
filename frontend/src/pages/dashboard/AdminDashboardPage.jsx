import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  Users,
  FolderKanban,
  CheckSquare,
  AlertTriangle,
  Clock,
  Wallet,
  CalendarOff,
  TrendingUp,
  Plus,
  FileBarChart2,
  UserPlus,
  Activity,
  Ban,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from 'recharts';
import axiosClient from '../../api/axiosClient';
import { useAuth } from '../../context/AuthContext';
import { StatCard, Badge, Avatar, PageHeader, SkeletonRows, EmptyState } from '../../components/common';
import { formatCurrency, formatDate, formatTime } from '../../utils/formatters';
import { DEPARTMENTS } from '../../utils/constants';

export default function AdminDashboardPage() {
  const { canAccessPayments, isAdmin } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [projects, setProjects] = useState([]);
  const [members, setMembers] = useState([]);
  const [filters, setFilters] = useState({ project: '', member: '', department: '', startDate: '', endDate: '' });

  const loadMeta = useCallback(async () => {
    try {
      const [pRes, uRes] = await Promise.all([
        axiosClient.get('/projects?limit=100'),
        axiosClient.get('/users?limit=100'),
      ]);
      setProjects(pRes.data.data || []);
      setMembers(uRes.data.data || []);
    } catch {
      // silent
    }
  }, []);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      Object.entries(filters).forEach(([k, v]) => { if (v) params.set(k, v); });
      const res = await axiosClient.get(`/dashboard/admin?${params.toString()}`);
      setData(res.data.data);
    } catch (err) {
      toast.error(err.userMessage);
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => { loadMeta(); }, [loadMeta]);
  useEffect(() => { loadDashboard(); }, [loadDashboard]);

  const s = data?.summary || {};
  const charts = data?.charts || {};
  const lists = data?.lists || {};

  return (
    <div className="space-y-6">
      <PageHeader
        title="Executive Dashboard"
        subtitle={`Real-time organization overview · ${data?.todayKey || ''}`}
        actions={
          <>
            {isAdmin && (
              <>
                <button onClick={() => navigate('/projects?new=1')} className="btn-primary">
                  <Plus className="w-4 h-4" /> Add Project
                </button>
                <button onClick={() => navigate('/members?new=1')} className="btn-secondary">
                  <UserPlus className="w-4 h-4" /> Add Member
                </button>
              </>
            )}
            <button onClick={() => navigate('/tasks?new=1')} className="btn-secondary">
              <CheckSquare className="w-4 h-4" /> Assign Task
            </button>
            {canAccessPayments && (
              <button onClick={() => navigate('/payments?new=1')} className="btn-secondary">
                <Wallet className="w-4 h-4" /> Record Payment
              </button>
            )}
            <button onClick={() => navigate('/reports')} className="btn-secondary">
              <FileBarChart2 className="w-4 h-4" /> Reports
            </button>
          </>
        }
      />

      {/* Filter bar */}
      <div className="card p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <select value={filters.project} onChange={(e) => setFilters((f) => ({ ...f, project: e.target.value }))} className="input-field py-2">
          <option value="">All Projects</option>
          {projects.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}
        </select>
        <select value={filters.member} onChange={(e) => setFilters((f) => ({ ...f, member: e.target.value }))} className="input-field py-2">
          <option value="">All Members</option>
          {members.map((m) => <option key={m._id} value={m._id}>{m.fullName}</option>)}
        </select>
        <select value={filters.department} onChange={(e) => setFilters((f) => ({ ...f, department: e.target.value }))} className="input-field py-2">
          <option value="">All Departments</option>
          {DEPARTMENTS.map((d) => <option key={d} value={d}>{d}</option>)}
        </select>
        <input type="date" value={filters.startDate} onChange={(e) => setFilters((f) => ({ ...f, startDate: e.target.value }))} className="input-field py-2" />
        <input type="date" value={filters.endDate} onChange={(e) => setFilters((f) => ({ ...f, endDate: e.target.value }))} className="input-field py-2" />
      </div>

      {loading && !data ? (
        <SkeletonRows rows={6} />
      ) : (
        <>
          {/* Summary KPI Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
            <StatCard title="Total Members" value={s.totalMembers ?? 0} subtitle={`${s.activeMembers ?? 0} active`} icon={Users} color="navy" onClick={() => navigate('/members')} />
            <StatCard title="Active Projects" value={s.activeProjects ?? 0} subtitle={`${s.totalProjects ?? 0} total · ${s.completedProjects ?? 0} done`} icon={FolderKanban} color="brand" onClick={() => navigate('/projects')} />
            <StatCard title="Total Tasks" value={s.totalTasks ?? 0} subtitle={`${s.completedTasks ?? 0} done · ${s.pendingTasks ?? 0} open`} icon={CheckSquare} color="emerald" onClick={() => navigate('/tasks')} />
            <StatCard title="Overdue Tasks" value={s.overdueTasks ?? 0} subtitle={`${s.blockedTasks ?? 0} blocked`} icon={AlertTriangle} color="red" onClick={() => navigate('/tasks?overdue=true')} />
            <StatCard title="Present Today" value={s.membersPresentToday ?? 0} subtitle={`${s.membersCurrentlyWorking ?? 0} working · ${s.membersOnLeaveToday ?? 0} leave`} icon={Clock} color="sky" onClick={() => navigate('/attendance')} />
            <StatCard title="Avg Utilization" value={`${s.avgResourceUtilization ?? 0}%`} subtitle={`${s.pendingLeaveRequests ?? 0} pending leave`} icon={TrendingUp} color="amber" onClick={() => navigate('/resources')} />
          </div>

          {canAccessPayments && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <StatCard title="Total Project Budget" value={formatCurrency(s.totalProjectBudget)} icon={Wallet} color="navy" onClick={() => navigate('/payments')} />
              <StatCard title="Total Payments Made" value={formatCurrency(s.totalPaymentsMade)} icon={CheckSquare} color="emerald" onClick={() => navigate('/payments')} />
              <StatCard title="Outstanding Payments" value={formatCurrency(s.pendingPayments)} icon={CalendarOff} color="amber" onClick={() => navigate('/payments')} />
            </div>
          )}

          {/* Charts Row 1 */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="card p-5 lg:col-span-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">Daily Productivity &amp; Attendance Trend</h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={charts.dailyTrends || []}>
                    <defs>
                      <linearGradient id="colorHours" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#7c3aed" stopOpacity={0.3} />
                        <stop offset="95%" stopColor="#7c3aed" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend />
                    <Area type="monotone" dataKey="hours" name="Logged Hours" stroke="#7c3aed" fillOpacity={1} fill="url(#colorHours)" />
                    <Area type="monotone" dataKey="completed" name="Tasks Completed" stroke="#10b981" fill="#10b98122" />
                    <Area type="monotone" dataKey="present" name="Members Present" stroke="#1e295d" fill="transparent" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="card p-5">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">Task Status Distribution</h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={charts.taskStatusChart || []} dataKey="value" nameKey="name" innerRadius={52} outerRadius={80} paddingAngle={3}>
                      {(charts.taskStatusChart || []).map((entry, idx) => (
                        <Cell key={idx} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Charts Row 2 */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="card p-5">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">Project Progress (%)</h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={charts.projectProgressChart || []} layout="vertical" margin={{ left: 10 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 11 }} />
                    <YAxis type="category" dataKey="name" width={115} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="progress" name="Progress %" fill="#5570f1" radius={[0, 6, 6, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="card p-5">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">Planned vs Actual Working Hours</h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={charts.projectProgressChart || []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="estimatedHours" name="Planned hrs" fill="#1e295d" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="actualHours" name="Actual hrs" fill="#8b5cf6" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Operational Lists */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="card p-5">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Today&apos;s Attendance</h3>
                <button onClick={() => navigate('/attendance')} className="text-xs font-medium text-brand-600 hover:underline">View all</button>
              </div>
              {lists.todayAttendance?.length ? (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {lists.todayAttendance.slice(0, 6).map((a) => (
                    <div key={a._id} className="py-2.5 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Avatar name={a.user?.fullName} src={a.user?.profilePhoto} size="sm" />
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-slate-800 dark:text-slate-100 truncate">{a.user?.fullName}</p>
                          <p className="text-[11px] text-slate-500">
                            {a.checkInTime ? `In ${formatTime(a.checkInTime)}` : 'No check-in'} {a.checkOutTime ? `· Out ${formatTime(a.checkOutTime)}` : ''} · {a.workMode}
                          </p>
                        </div>
                      </div>
                      <Badge label={a.status} />
                    </div>
                  ))}
                </div>
              ) : <EmptyState title="No attendance records today" />}
            </div>

            <div className="card p-5">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Ban className="w-4 h-4 text-red-500" /> Overdue Tasks
                </h3>
                <button onClick={() => navigate('/tasks?overdue=true')} className="text-xs font-medium text-brand-600 hover:underline">View all</button>
              </div>
              {lists.overdueTasks?.length ? (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {lists.overdueTasks.slice(0, 6).map((t) => (
                    <div key={t._id} className="py-2.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-800 dark:text-slate-100 truncate">{t.title}</p>
                        <p className="text-[11px] text-slate-500">{t.project?.name} · Due {formatDate(t.dueDate)}</p>
                      </div>
                      <Badge label={t.priority} />
                    </div>
                  ))}
                </div>
              ) : <EmptyState title="No overdue tasks 🎉" />}
            </div>

            <div className="card p-5">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Pending Approvals</h3>
                <button onClick={() => navigate('/leave')} className="text-xs font-medium text-brand-600 hover:underline">Review</button>
              </div>
              {lists.pendingLeaves?.length || lists.pendingMembers?.length ? (
                <div className="space-y-2.5">
                  {(lists.pendingMembers || []).map((m) => (
                    <div key={m._id} className="p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-900 flex items-center justify-between">
                      <div>
                        <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">{m.fullName} — Member Signup</p>
                        <p className="text-[11px] text-slate-500">{m.department}</p>
                      </div>
                      <button onClick={() => navigate('/members')} className="text-xs font-semibold text-brand-700 hover:underline">Approve</button>
                    </div>
                  ))}
                  {(lists.pendingLeaves || []).map((lv) => (
                    <div key={lv._id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between">
                      <div>
                        <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">{lv.user?.fullName} — {lv.leaveType} Leave</p>
                        <p className="text-[11px] text-slate-500">{lv.startDateKey} to {lv.endDateKey} ({lv.totalDays}d)</p>
                      </div>
                      <Badge label="Pending" />
                    </div>
                  ))}
                </div>
              ) : <EmptyState title="All caught up on approvals" />}
            </div>

            <div className="card p-5">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Activity className="w-4 h-4 text-brand-500" /> Recent Activity
                </h3>
                {isAdmin && <button onClick={() => navigate('/audit-logs')} className="text-xs font-medium text-brand-600 hover:underline">Audit logs</button>}
              </div>
              {lists.recentActivity?.length ? (
                <div className="space-y-2.5">
                  {lists.recentActivity.slice(0, 7).map((act) => (
                    <div key={act._id} className="flex items-start justify-between gap-3 text-xs">
                      <div className="min-w-0">
                        <span className="font-semibold text-slate-800 dark:text-slate-100">{act.actorName}</span>{' '}
                        <span className="text-slate-600 dark:text-slate-300">{act.description}</span>
                      </div>
                      <span className="text-[10px] text-slate-400 shrink-0">{formatTime(act.createdAt)}</span>
                    </div>
                  ))}
                </div>
              ) : <EmptyState title="No recent activity yet" />}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

