const PDFDocument = require('pdfkit');
const ExcelJS = require('exceljs');
const Report = require('../models/Report');
const Project = require('../models/Project');
const Task = require('../models/Task');
const User = require('../models/User');
const Attendance = require('../models/Attendance');
const TimeLog = require('../models/TimeLog');
const DailyUpdate = require('../models/DailyUpdate');
const LeaveRequest = require('../models/LeaveRequest');
const Payment = require('../models/Payment');
const Milestone = require('../models/Milestone');
const { computeResourceUtilization } = require('./resourceService');
const { generateCode } = require('../utils/crypto');
const { dateKeyToUtcRange, getDateKey, getWeekBounds, getMonthBounds } = require('../utils/dateUtils');

function buildScopeKey({ type, periodStartKey, periodEndKey, project, member, department, status, includeFinancials, includeLeaveDetails }) {
  return [
    type,
    periodStartKey,
    periodEndKey,
    project || 'all',
    member || 'all',
    department || 'all',
    status || 'all',
    includeFinancials ? 'fin1' : 'fin0',
    includeLeaveDetails ? 'lv1' : 'lv0',
  ].join(':');
}

async function generateReport({
  orgId,
  type = 'daily',
  periodStartKey,
  periodEndKey,
  filters = {},
  generatedBy = null,
  generationSource = 'manual',
  timeZone = 'Asia/Kolkata',
  forceNew = false,
}) {
  let startKey = periodStartKey;
  let endKey = periodEndKey;
  if (!startKey || !endKey) {
    if (type === 'daily') {
      startKey = getDateKey(new Date(), timeZone);
      endKey = startKey;
    } else if (type === 'weekly') {
      const b = getWeekBounds(new Date(), timeZone);
      startKey = b.startKey;
      endKey = b.endKey;
    } else {
      const b = getMonthBounds(new Date(), timeZone);
      startKey = b.startKey;
      endKey = b.endKey;
    }
  }

  const scopeKey = buildScopeKey({
    type,
    periodStartKey: startKey,
    periodEndKey: endKey,
    project: filters.project,
    member: filters.member,
    department: filters.department,
    status: filters.status,
    includeFinancials: filters.includeFinancials,
    includeLeaveDetails: filters.includeLeaveDetails,
  });

  if (!forceNew) {
    const existing = await Report.findOne({ organization: orgId, scopeKey });
    if (existing) {
      return { report: existing, duplicate: true };
    }
  }

  const { start, end } = dateKeyToUtcRange(startKey, endKey);

  // Scoped entities
  const projectFilter = { organization: orgId, isArchived: false };
  if (filters.project) projectFilter._id = filters.project;
  if (filters.department) projectFilter.department = filters.department;

  const projects = await Project.find(projectFilter)
    .populate('projectManager', 'fullName email')
    .lean();
  const projectIds = projects.map((p) => p._id);

  const userFilter = { organization: orgId, accountStatus: { $in: ['Active', 'Suspended'] } };
  if (filters.member) userFilter._id = filters.member;
  if (filters.department) userFilter.department = filters.department;
  const users = await User.find(userFilter).select('fullName employeeId email designation department weeklyCapacityHours').lean();
  const userIds = users.map((u) => u._id);

  const taskFilter = { organization: orgId, project: { $in: projectIds } };
  if (filters.member) taskFilter.assignees = filters.member;
  if (filters.status) taskFilter.status = filters.status;

  const [tasks, attendance, timeLogs, dailyUpdates, milestones] = await Promise.all([
    Task.find(taskFilter).populate('project', 'name projectCode').populate('assignees', 'fullName employeeId').lean(),
    Attendance.find({
      organization: orgId,
      user: { $in: userIds },
      dateKey: { $gte: startKey, $lte: endKey },
    })
      .populate('user', 'fullName employeeId department')
      .lean(),
    TimeLog.find({
      organization: orgId,
      user: { $in: userIds },
      project: { $in: projectIds },
      dateKey: { $gte: startKey, $lte: endKey },
    }).lean(),
    DailyUpdate.find({
      organization: orgId,
      user: { $in: userIds },
      project: { $in: projectIds },
      dateKey: { $gte: startKey, $lte: endKey },
    })
      .populate('user', 'fullName employeeId')
      .populate('project', 'name projectCode')
      .lean(),
    Milestone.find({ organization: orgId, project: { $in: projectIds } }).lean(),
  ]);

  const now = new Date();
  const tasksCreatedInPeriod = tasks.filter((t) => new Date(t.createdAt) >= start && new Date(t.createdAt) <= end);
  const completedInPeriod = tasks.filter(
    (t) => t.status === 'Completed' && t.completionDate && new Date(t.completionDate) >= start && new Date(t.completionDate) <= end
  );
  const inProgressTasks = tasks.filter((t) => t.status === 'In Progress' || t.status === 'In Review');
  const blockedTasks = tasks.filter((t) => t.status === 'Blocked');
  const overdueTasks = tasks.filter(
    (t) => !['Completed', 'Cancelled'].includes(t.status) && new Date(t.dueDate) < now
  );
  const pendingTasks = tasks.filter((t) => ['To Do', 'In Progress', 'In Review', 'Blocked'].includes(t.status));

  const totalAttendanceHours = Math.round(attendance.reduce((s, a) => s + (Number(a.totalWorkingHours) || 0), 0) * 100) / 100;
  const totalLoggedHours = Math.round(timeLogs.reduce((s, l) => s + (Number(l.hours) || 0), 0) * 100) / 100;
  const totalPlannedHours = Math.round(tasks.reduce((s, t) => s + (Number(t.estimatedHours) || 0), 0) * 100) / 100;
  const totalActualHours = Math.max(totalAttendanceHours, totalLoggedHours);

  const projectProgress = projects.map((p) => {
    const pTasks = tasks.filter((t) => String(t.project?._id || t.project) === String(p._id));
    const pCompleted = pTasks.filter((t) => t.status === 'Completed').length;
    const pBlocked = pTasks.filter((t) => t.status === 'Blocked').length;
    const pMilestones = milestones.filter((m) => String(m.project) === String(p._id));
    const pHours = timeLogs
      .filter((l) => String(l.project) === String(p._id))
      .reduce((s, l) => s + (Number(l.hours) || 0), 0);
    return {
      projectId: p._id,
      projectCode: p.projectCode,
      name: p.name,
      status: p.status,
      department: p.department,
      progressPercentage: p.progressPercentage,
      totalTasks: pTasks.length,
      completedTasks: pCompleted,
      blockedTasks: pBlocked,
      hoursLogged: Math.round(pHours * 100) / 100,
      estimatedHours: p.estimatedHours || 0,
      milestonesCompleted: pMilestones.filter((m) => m.status === 'Completed').length,
      totalMilestones: pMilestones.length,
    };
  });

  const memberContributions = users.map((u) => {
    const uid = String(u._id);
    const mAtt = attendance.filter((a) => String(a.user?._id || a.user) === uid);
    const mTasks = tasks.filter((t) => (t.assignees || []).some((a) => String(a._id || a) === uid));
    const mUpdates = dailyUpdates.filter((du) => String(du.user?._id || du.user) === uid);
    const mHours = Math.round(mAtt.reduce((s, a) => s + (Number(a.totalWorkingHours) || 0), 0) * 100) / 100;
    return {
      userId: u._id,
      employeeId: u.employeeId,
      fullName: u.fullName,
      department: u.department,
      designation: u.designation,
      attendanceDays: mAtt.filter((a) => ['Present', 'Half Day'].includes(a.status)).length,
      totalHours: mHours,
      tasksAssigned: mTasks.length,
      tasksCompleted: mTasks.filter((t) => t.status === 'Completed').length,
      tasksInProgress: mTasks.filter((t) => ['In Progress', 'In Review'].includes(t.status)).length,
      tasksBlocked: mTasks.filter((t) => t.status === 'Blocked').length,
      updatesSubmitted: mUpdates.filter((du) => du.status !== 'Draft').length,
      workCompletedToday: mUpdates.map((du) => du.workCompletedToday).filter(Boolean).join(' | '),
      challengesFaced: mUpdates.map((du) => du.challengesFaced).filter(Boolean).join(' | '),
      supportRequired: mUpdates.map((du) => du.supportRequired).filter(Boolean).join(' | '),
      planForTomorrow: mUpdates.map((du) => du.planForTomorrow).filter(Boolean).join(' | '),
    };
  });

  const blockers = blockedTasks.map((t) => ({
    taskCode: t.taskCode,
    title: t.title,
    project: t.project?.name || '',
    reason: t.blockerReason || 'No reason provided',
    expectedResolutionDate: t.expectedResolutionDate,
    assignees: (t.assignees || []).map((a) => a.fullName).join(', '),
  }));

  const summary = {
    periodStartKey: startKey,
    periodEndKey: endKey,
    totalProjects: projects.length,
    activeProjects: projects.filter((p) => p.status === 'Active').length,
    totalMembers: users.length,
    totalTasks: tasks.length,
    tasksCreatedInPeriod: tasksCreatedInPeriod.length,
    completedTasks: tasks.filter((t) => t.status === 'Completed').length,
    completedInPeriod: completedInPeriod.length,
    inProgressTasks: inProgressTasks.length,
    pendingTasks: pendingTasks.length,
    blockedTasks: blockedTasks.length,
    overdueTasks: overdueTasks.length,
    totalAttendanceRecords: attendance.length,
    presentRecords: attendance.filter((a) => a.status === 'Present').length,
    totalPlannedHours,
    totalActualHours,
    dailyUpdatesSubmitted: dailyUpdates.filter((du) => du.status !== 'Draft').length,
  };

  const sections = {
    projectProgress,
    memberContributions,
    blockers,
    overdueTaskList: overdueTasks.slice(0, 50).map((t) => ({
      taskCode: t.taskCode,
      title: t.title,
      project: t.project?.name || '',
      dueDate: t.dueDate,
      priority: t.priority,
      status: t.status,
      assignees: (t.assignees || []).map((a) => a.fullName).join(', '),
    })),
    dailyUpdatesSummary: dailyUpdates.map((du) => ({
      dateKey: du.dateKey,
      member: du.user?.fullName || '',
      project: du.project?.name || '',
      totalHours: du.totalHours,
      workCompletedToday: du.workCompletedToday,
      reasonForPendingWork: du.reasonForPendingWork,
      supportRequired: du.supportRequired,
      planForTomorrow: du.planForTomorrow,
      status: du.status,
    })),
  };

  // Optional authorized leave summary
  if (filters.includeLeaveDetails) {
    const leaves = await LeaveRequest.find({
      organization: orgId,
      user: { $in: userIds },
      startDateKey: { $lte: endKey },
      endDateKey: { $gte: startKey },
    })
      .populate('user', 'fullName employeeId')
      .lean();
    summary.leaveRequestsCount = leaves.length;
    summary.approvedLeaveDays = leaves
      .filter((l) => l.status === 'Approved')
      .reduce((s, l) => s + (Number(l.totalDays) || 0), 0);
    sections.leaveSummary = leaves.map((l) => ({
      member: l.user?.fullName || '',
      leaveType: l.leaveType,
      startDateKey: l.startDateKey,
      endDateKey: l.endDateKey,
      totalDays: l.totalDays,
      status: l.status,
    }));
  }

  // Optional authorized financial summary
  if (filters.includeFinancials) {
    const paymentFilter = { organization: orgId };
    if (filters.project) paymentFilter.project = filters.project;
    if (filters.member) paymentFilter.user = filters.member;
    const payments = await Payment.find(paymentFilter).populate('user', 'fullName employeeId').lean();
    const totalBudget = projects.reduce((s, p) => s + (Number(p.budget) || 0), 0);
    const totalPaid = payments.reduce((s, p) => s + (Number(p.amountPaid) || 0), 0);
    const totalOutstanding = payments.reduce((s, p) => s + (Number(p.outstandingAmount) || 0), 0);
    summary.totalBudget = totalBudget;
    summary.totalPaid = totalPaid;
    summary.totalOutstanding = totalOutstanding;
    sections.financialSummary = {
      totalBudget,
      totalPaid,
      totalOutstanding,
      paymentCount: payments.length,
    };
  }

  // Include resource utilization for weekly/monthly
  if (type === 'weekly' || type === 'monthly') {
    const util = await computeResourceUtilization({
      orgId,
      weekStartKey: startKey,
      weekEndKey: endKey,
      timeZone,
      department: filters.department,
      projectId: filters.project,
    });
    summary.avgUtilizationPercentage = util.summary.avgUtilizationPercentage;
    summary.avgAllocationPercentage = util.summary.avgAllocationPercentage;
    sections.resourceUtilization = util.summary;
  }

  const label = type.charAt(0).toUpperCase() + type.slice(1);
  const title = `${label} Report (${startKey}${startKey !== endKey ? ` to ${endKey}` : ''})`;

  const report = await Report.create({
    organization: orgId,
    reportCode: generateCode('RPT', 6),
    title,
    type,
    periodStartKey: startKey,
    periodEndKey: endKey,
    scopeKey: forceNew ? `${scopeKey}:${Date.now()}` : scopeKey,
    filters: {
      project: filters.project || null,
      member: filters.member || null,
      department: filters.department || '',
      status: filters.status || '',
      includeFinancials: Boolean(filters.includeFinancials),
      includeLeaveDetails: Boolean(filters.includeLeaveDetails),
    },
    generatedBy,
    generationSource,
    generatedAt: new Date(),
    summary,
    sections,
  });

  return { report, duplicate: false };
}

function csvEscape(value) {
  const str = String(value ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function reportToCSV(report) {
  const lines = [];
  lines.push(`Report Title,${csvEscape(report.title)}`);
  lines.push(`Report Code,${csvEscape(report.reportCode)}`);
  lines.push(`Period,${csvEscape(report.periodStartKey)} to ${csvEscape(report.periodEndKey)}`);
  lines.push(`Generated At,${csvEscape(new Date(report.generatedAt).toISOString())}`);
  lines.push('');
  lines.push('--- SUMMARY ---');
  for (const [k, v] of Object.entries(report.summary || {})) {
    lines.push(`${csvEscape(k)},${csvEscape(v)}`);
  }
  lines.push('');
  lines.push('--- PROJECT PROGRESS ---');
  lines.push('Code,Project,Status,Progress %,Total Tasks,Completed,Blocked,Hours Logged,Estimated Hours');
  for (const p of report.sections?.projectProgress || []) {
    lines.push(
      [p.projectCode, p.name, p.status, p.progressPercentage, p.totalTasks, p.completedTasks, p.blockedTasks, p.hoursLogged, p.estimatedHours]
        .map(csvEscape)
        .join(',')
    );
  }
  lines.push('');
  lines.push('--- MEMBER CONTRIBUTIONS ---');
  lines.push('Employee ID,Name,Department,Attendance Days,Hours,Assigned,Completed,In Progress,Blocked,Updates');
  for (const m of report.sections?.memberContributions || []) {
    lines.push(
      [m.employeeId, m.fullName, m.department, m.attendanceDays, m.totalHours, m.tasksAssigned, m.tasksCompleted, m.tasksInProgress, m.tasksBlocked, m.updatesSubmitted]
        .map(csvEscape)
        .join(',')
    );
  }
  return lines.join('\n');
}

async function reportToExcelBuffer(report) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Vega Robotics Pvt Ltd';
  wb.created = new Date();

  const summarySheet = wb.addWorksheet('Summary');
  summarySheet.columns = [
    { header: 'Metric', key: 'metric', width: 32 },
    { header: 'Value', key: 'value', width: 28 },
  ];
  summarySheet.addRow({ metric: 'Title', value: report.title });
  summarySheet.addRow({ metric: 'Report Code', value: report.reportCode });
  summarySheet.addRow({ metric: 'Type', value: report.type });
  summarySheet.addRow({ metric: 'Period', value: `${report.periodStartKey} to ${report.periodEndKey}` });
  for (const [k, v] of Object.entries(report.summary || {})) {
    summarySheet.addRow({ metric: k, value: String(v) });
  }
  summarySheet.getRow(1).font = { bold: true };

  const projSheet = wb.addWorksheet('Projects');
  projSheet.columns = [
    { header: 'Code', key: 'projectCode', width: 14 },
    { header: 'Project', key: 'name', width: 30 },
    { header: 'Status', key: 'status', width: 14 },
    { header: 'Progress %', key: 'progressPercentage', width: 12 },
    { header: 'Total Tasks', key: 'totalTasks', width: 12 },
    { header: 'Completed', key: 'completedTasks', width: 12 },
    { header: 'Blocked', key: 'blockedTasks', width: 10 },
    { header: 'Hours Logged', key: 'hoursLogged', width: 14 },
  ];
  projSheet.addRows(report.sections?.projectProgress || []);
  projSheet.getRow(1).font = { bold: true };

  const memSheet = wb.addWorksheet('Members');
  memSheet.columns = [
    { header: 'Emp ID', key: 'employeeId', width: 14 },
    { header: 'Name', key: 'fullName', width: 24 },
    { header: 'Department', key: 'department', width: 22 },
    { header: 'Attendance Days', key: 'attendanceDays', width: 16 },
    { header: 'Total Hours', key: 'totalHours', width: 12 },
    { header: 'Assigned', key: 'tasksAssigned', width: 10 },
    { header: 'Completed', key: 'tasksCompleted', width: 10 },
    { header: 'Blocked', key: 'tasksBlocked', width: 10 },
    { header: 'Updates', key: 'updatesSubmitted', width: 10 },
  ];
  memSheet.addRows(report.sections?.memberContributions || []);
  memSheet.getRow(1).font = { bold: true };

  if (report.sections?.blockers?.length) {
    const blockerSheet = wb.addWorksheet('Blockers');
    blockerSheet.columns = [
      { header: 'Task Code', key: 'taskCode', width: 14 },
      { header: 'Title', key: 'title', width: 30 },
      { header: 'Project', key: 'project', width: 24 },
      { header: 'Reason', key: 'reason', width: 40 },
      { header: 'Assignees', key: 'assignees', width: 24 },
    ];
    blockerSheet.addRows(report.sections.blockers);
    blockerSheet.getRow(1).font = { bold: true };
  }

  return wb.xlsx.writeBuffer();
}

function reportToPDFBuffer(report) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 40, size: 'A4' });
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.fontSize(20).fillColor('#1e295d').text(report.title, { align: 'left' });
    doc.moveDown(0.3);
    doc.fontSize(10).fillColor('#64748b').text(`Code: ${report.reportCode}  |  Type: ${report.type.toUpperCase()}  |  Period: ${report.periodStartKey} to ${report.periodEndKey}`);
    doc.text(`Generated: ${new Date(report.generatedAt).toISOString()}`);
    doc.moveDown(1);

    doc.fontSize(13).fillColor('#1e295d').text('Executive Summary');
    doc.moveTo(40, doc.y).lineTo(555, doc.y).strokeColor('#cbd5e1').stroke();
    doc.moveDown(0.4);
    doc.fontSize(10).fillColor('#334155');
    for (const [key, val] of Object.entries(report.summary || {})) {
      if (['periodStartKey', 'periodEndKey'].includes(key)) continue;
      const label = key.replace(/([A-Z])/g, ' $1').replace(/^./, (s) => s.toUpperCase());
      doc.text(`${label}: ${val}`);
    }

    doc.moveDown(1);
    doc.fontSize(13).fillColor('#1e295d').text('Project Progress');
    doc.moveTo(40, doc.y).lineTo(555, doc.y).strokeColor('#cbd5e1').stroke();
    doc.moveDown(0.4);
    doc.fontSize(9.5).fillColor('#334155');
    for (const p of (report.sections?.projectProgress || []).slice(0, 25)) {
      doc.text(`• [${p.projectCode}] ${p.name} — ${p.progressPercentage}% | Status: ${p.status} | Tasks: ${p.completedTasks}/${p.totalTasks} | Hours: ${p.hoursLogged}h`);
    }

    doc.moveDown(1);
    doc.fontSize(13).fillColor('#1e295d').text('Team Member Contributions');
    doc.moveTo(40, doc.y).lineTo(555, doc.y).strokeColor('#cbd5e1').stroke();
    doc.moveDown(0.4);
    doc.fontSize(9.5).fillColor('#334155');
    for (const m of (report.sections?.memberContributions || []).slice(0, 30)) {
      doc.text(`• ${m.fullName} (${m.employeeId}) — Hours: ${m.totalHours}h | Attendance: ${m.attendanceDays}d | Done: ${m.tasksCompleted}/${m.tasksAssigned} | Blocked: ${m.tasksBlocked} | Updates: ${m.updatesSubmitted}`);
    }

    if (report.sections?.blockers?.length) {
      doc.moveDown(1);
      doc.fontSize(13).fillColor('#b91c1c').text('Blocked Tasks & Risks');
      doc.moveTo(40, doc.y).lineTo(555, doc.y).strokeColor('#fecaca').stroke();
      doc.moveDown(0.4);
      doc.fontSize(9.5).fillColor('#334155');
      for (const b of report.sections.blockers.slice(0, 20)) {
        doc.text(`• [${b.taskCode}] ${b.title} (${b.project}) — ${b.reason}`);
      }
    }

    doc.end();
  });
}

module.exports = { generateReport, reportToCSV, reportToExcelBuffer, reportToPDFBuffer };

