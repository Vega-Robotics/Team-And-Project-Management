const User = require('../models/User');
const Project = require('../models/Project');
const Task = require('../models/Task');
const Attendance = require('../models/Attendance');
const DailyUpdate = require('../models/DailyUpdate');
const LeaveRequest = require('../models/LeaveRequest');
const Payment = require('../models/Payment');
const Milestone = require('../models/Milestone');
const AuditLog = require('../models/AuditLog');
const { ROLES } = require('../constants/roles');
const { asyncHandler } = require('../middleware/errorHandler');
const { canUserAccessPayments } = require('../middleware/authorize');
const { sendSuccess } = require('../utils/apiResponse');
const { getDateKey, getWeekBounds } = require('../utils/dateUtils');
const { computeResourceUtilization } = require('../services/resourceService');

const getAdminDashboard = asyncHandler(async (req, res) => {
  const { project, member, department, startDate, endDate } = req.query;
  const tz = req.orgTimezone;
  const todayKey = getDateKey(new Date(), tz);
  const weekBounds = getWeekBounds(new Date(), tz);
  const rangeStart = startDate || weekBounds.startKey;
  const rangeEnd = endDate || todayKey;

  const userFilter = { organization: req.orgId };
  if (department) userFilter.department = department;
  if (member) userFilter._id = member;

  const projectFilter = { organization: req.orgId, isArchived: false };
  if (department) projectFilter.department = department;
  if (project) projectFilter._id = project;
  if (req.user.role === ROLES.MANAGER) {
    projectFilter.$or = [{ projectManager: req.user._id }, { teamMembers: req.user._id }];
  }

  const [users, projects] = await Promise.all([
    User.find(userFilter).select('fullName employeeId department role accountStatus profilePhoto').lean(),
    Project.find(projectFilter).populate('projectManager', 'fullName').lean(),
  ]);

  const projectIds = projects.map((p) => p._id);
  const taskFilter = { organization: req.orgId, project: { $in: projectIds } };
  if (member) taskFilter.assignees = member;

  const canSeeFin = canUserAccessPayments(req.user);

  const [
    tasks,
    todayAttendance,
    rangeAttendance,
    pendingLeaves,
    payments,
    recentUpdates,
    upcomingMilestones,
    recentActivity,
    utilData,
  ] = await Promise.all([
    Task.find(taskFilter).populate('project', 'name projectCode').populate('assignees', 'fullName profilePhoto').lean(),
    Attendance.find({ organization: req.orgId, dateKey: todayKey }).populate('user', 'fullName employeeId department profilePhoto').lean(),
    Attendance.find({ organization: req.orgId, dateKey: { $gte: rangeStart, $lte: rangeEnd } }).lean(),
    LeaveRequest.find({ organization: req.orgId, status: 'Pending' }).populate('user', 'fullName employeeId department').sort({ createdAt: -1 }).lean(),
    canSeeFin ? Payment.find({ organization: req.orgId, ...(project ? { project } : {}) }).lean() : Promise.resolve([]),
    DailyUpdate.find({ organization: req.orgId, project: { $in: projectIds }, status: { $ne: 'Draft' } })
      .populate('user', 'fullName employeeId profilePhoto')
      .populate('project', 'name projectCode')
      .sort({ submittedAt: -1 })
      .limit(8)
      .lean(),
    Milestone.find({
      organization: req.orgId,
      project: { $in: projectIds },
      status: { $ne: 'Completed' },
    })
      .populate('project', 'name projectCode')
      .sort({ dueDate: 1 })
      .limit(8)
      .lean(),
    AuditLog.find({ organization: req.orgId }).sort({ createdAt: -1 }).limit(12).lean(),
    computeResourceUtilization({ orgId: req.orgId, timeZone: tz, department, projectId: project || '' }),
  ]);

  const now = new Date();
  const inSevenDays = new Date(now.getTime() + 7 * 86400000);

  const activeUsers = users.filter((u) => u.accountStatus === 'Active');
  const completedTasks = tasks.filter((t) => t.status === 'Completed');
  const blockedTasks = tasks.filter((t) => t.status === 'Blocked');
  const overdueTasks = tasks.filter((t) => !['Completed', 'Cancelled'].includes(t.status) && new Date(t.dueDate) < now);
  const pendingTasks = tasks.filter((t) => ['To Do', 'In Progress', 'In Review'].includes(t.status));

  const summary = {
    totalMembers: users.length,
    activeMembers: activeUsers.length,
    pendingApprovalMembers: users.filter((u) => u.accountStatus === 'Pending').length,
    totalProjects: projects.length,
    activeProjects: projects.filter((p) => p.status === 'Active').length,
    completedProjects: projects.filter((p) => p.status === 'Completed').length,
    totalTasks: tasks.length,
    completedTasks: completedTasks.length,
    pendingTasks: pendingTasks.length,
    overdueTasks: overdueTasks.length,
    blockedTasks: blockedTasks.length,
    membersPresentToday: todayAttendance.filter((a) => ['Present', 'Half Day', 'Pending Correction'].includes(a.status)).length,
    membersCurrentlyWorking: todayAttendance.filter((a) => a.checkInTime && !a.checkOutTime).length,
    membersOnLeaveToday: todayAttendance.filter((a) => a.status === 'On Leave').length,
    pendingLeaveRequests: pendingLeaves.length,
    totalProjectBudget: canSeeFin ? projects.reduce((s, p) => s + (Number(p.budget) || 0), 0) : null,
    totalPaymentsMade: canSeeFin ? Math.round(payments.reduce((s, p) => s + (Number(p.amountPaid) || 0), 0) * 100) / 100 : null,
    pendingPayments: canSeeFin ? Math.round(payments.reduce((s, p) => s + (Number(p.outstandingAmount) || 0), 0) * 100) / 100 : null,
    avgResourceUtilization: utilData.summary.avgUtilizationPercentage,
  };

  // Daily task completion & attendance trend chart (last 7 days or selected range)
  const dailyMap = new Map();
  for (let i = 6; i >= 0; i--) {
    const dk = getDateKey(new Date(Date.now() - i * 86400000), tz);
    dailyMap.set(dk, { date: dk.slice(5), completed: 0, present: 0, hours: 0 });
  }
  for (const t of completedTasks) {
    if (!t.completionDate) continue;
    const dk = getDateKey(t.completionDate, tz);
    if (dailyMap.has(dk)) dailyMap.get(dk).completed += 1;
  }
  for (const a of rangeAttendance) {
    if (dailyMap.has(a.dateKey)) {
      if (['Present', 'Half Day'].includes(a.status)) dailyMap.get(a.dateKey).present += 1;
      dailyMap.get(a.dateKey).hours = Math.round((dailyMap.get(a.dateKey).hours + (a.totalWorkingHours || 0)) * 10) / 10;
    }
  }

  // Task status distribution
  const taskStatusChart = [
    { name: 'Completed', value: completedTasks.length, color: '#10b981' },
    { name: 'In Progress', value: tasks.filter((t) => t.status === 'In Progress').length, color: '#6366f1' },
    { name: 'To Do', value: tasks.filter((t) => t.status === 'To Do').length, color: '#94a3b8' },
    { name: 'In Review', value: tasks.filter((t) => t.status === 'In Review').length, color: '#f59e0b' },
    { name: 'Blocked', value: blockedTasks.length, color: '#ef4444' },
  ];

  // Project progress & planned vs actual hours
  const projectProgressChart = projects.slice(0, 8).map((p) => ({
    name: p.name.length > 18 ? `${p.name.slice(0, 16)}…` : p.name,
    progress: p.progressPercentage,
    estimatedHours: p.estimatedHours || 0,
    actualHours: p.actualHours || 0,
    budget: canSeeFin ? p.budget || 0 : undefined,
    actualSpent: canSeeFin
      ? payments.filter((pay) => String(pay.project) === String(p._id)).reduce((s, pay) => s + (pay.amountPaid || 0), 0)
      : undefined,
  }));

  // Payment status breakdown
  const paymentStatusChart = canSeeFin
    ? [
        { name: 'Paid', value: payments.filter((p) => p.status === 'Paid').length },
        { name: 'Partially Paid', value: payments.filter((p) => p.status === 'Partially Paid').length },
        { name: 'Pending', value: payments.filter((p) => p.status === 'Pending').length },
        { name: 'Overdue', value: payments.filter((p) => p.status === 'Overdue').length },
      ]
    : [];

  // Resource allocation by project
  const resourceByProject = projects.slice(0, 8).map((p) => ({
    name: p.projectCode,
    members: (p.teamMembers || []).length,
    hours: p.actualHours || 0,
  }));

  const upcomingDeadlines = tasks
    .filter((t) => !['Completed', 'Cancelled'].includes(t.status) && new Date(t.dueDate) >= now && new Date(t.dueDate) <= inSevenDays)
    .sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate))
    .slice(0, 8);

  return sendSuccess(res, {
    todayKey,
    summary,
    charts: {
      dailyTrends: [...dailyMap.values()],
      taskStatusChart,
      projectProgressChart,
      paymentStatusChart,
      resourceByProject,
    },
    lists: {
      todayAttendance,
      recentActivity,
      upcomingDeadlines,
      overdueTasks: overdueTasks.slice(0, 8),
      pendingLeaves: pendingLeaves.slice(0, 8),
      recentUpdates,
      upcomingMilestones,
      pendingMembers: users.filter((u) => u.accountStatus === 'Pending').slice(0, 8),
    },
  });
});

const getMemberDashboard = asyncHandler(async (req, res) => {
  const tz = req.orgTimezone;
  const todayKey = getDateKey(new Date(), tz);
  const weekBounds = getWeekBounds(new Date(), tz);
  const now = new Date();

  const [projects, tasks, todayAttendance, weekAttendance, todayUpdate, pendingLeaves, payments] = await Promise.all([
    Project.find({
      organization: req.orgId,
      isArchived: false,
      $or: [{ teamMembers: req.user._id }, { projectManager: req.user._id }],
    })
      .select('name projectCode status progressPercentage priority expectedCompletionDate projectType')
      .lean(),
    Task.find({ organization: req.orgId, assignees: req.user._id })
      .populate('project', 'name projectCode')
      .sort({ dueDate: 1 })
      .lean(),
    Attendance.findOne({ organization: req.orgId, user: req.user._id, dateKey: todayKey }).lean(),
    Attendance.find({
      organization: req.orgId,
      user: req.user._id,
      dateKey: { $gte: weekBounds.startKey, $lte: weekBounds.endKey },
    }).lean(),
    DailyUpdate.findOne({
      organization: req.orgId,
      user: req.user._id,
      dateKey: todayKey,
      reportType: 'daily',
    }).lean(),
    LeaveRequest.find({ organization: req.orgId, user: req.user._id, status: 'Pending' }).lean(),
    Payment.find({ organization: req.orgId, user: req.user._id, isVisibleToMember: true }).sort({ createdAt: -1 }).limit(5).lean(),
  ]);

  const weeklyHours = Math.round(weekAttendance.reduce((s, a) => s + (Number(a.totalWorkingHours) || 0), 0) * 100) / 100;
  const activeTasks = tasks.filter((t) => ['To Do', 'In Progress', 'In Review', 'Blocked'].includes(t.status));
  const completedTasks = tasks.filter((t) => t.status === 'Completed');
  const overdueTasks = activeTasks.filter((t) => new Date(t.dueDate) < now);

  const summary = {
    assignedProjects: projects.length,
    activeTasks: activeTasks.length,
    completedTasks: completedTasks.length,
    overdueTasks: overdueTasks.length,
    todayWorkingHours: todayAttendance?.totalWorkingHours || 0,
    weeklyWorkingHours: weeklyHours,
    dailyUpdateStatus: todayUpdate ? todayUpdate.status : 'Not Submitted',
    pendingLeaveRequests: pendingLeaves.length,
    latestPaymentStatus: payments[0]?.status || 'No records',
    latestPaymentAmount: payments[0]?.netPayableAmount || 0,
    currency: payments[0]?.currency || 'INR',
  };

  return sendSuccess(res, {
    todayKey,
    summary,
    todayAttendance,
    projects,
    myTasks: activeTasks.slice(0, 10),
    overdueTaskList: overdueTasks.slice(0, 5),
    recentPayments: payments,
    leaveBalances: req.user.leaveBalances || {},
  });
});

module.exports = { getAdminDashboard, getMemberDashboard };

