const User = require('../models/User');
const ResourceAllocation = require('../models/ResourceAllocation');
const ProjectMember = require('../models/ProjectMember');
const Attendance = require('../models/Attendance');
const TimeLog = require('../models/TimeLog');
const LeaveRequest = require('../models/LeaveRequest');
const Task = require('../models/Task');
const { getWeekBounds, countWorkingDaysBetween } = require('../utils/dateUtils');

function safePercentage(numerator, denominator) {
  if (!denominator || denominator <= 0) return 0;
  return Math.round((numerator / denominator) * 1000) / 10;
}

function getUtilizationStatus(allocationPct, utilizationPct) {
  const peak = Math.max(allocationPct, utilizationPct);
  if (peak > 100) return 'Overallocated';
  if (peak >= 70) return 'Optimal';
  if (peak >= 40) return 'Balanced';
  return 'Underallocated';
}

async function computeResourceUtilization({
  orgId,
  weekStartKey,
  weekEndKey,
  timeZone = 'Asia/Kolkata',
  workingDays = [1, 2, 3, 4, 5],
  standardHoursPerDay = 8,
  department = '',
  skill = '',
  projectId = '',
}) {
  const bounds =
    weekStartKey && weekEndKey
      ? { startKey: weekStartKey, endKey: weekEndKey }
      : getWeekBounds(new Date(), timeZone);

  const userFilter = { organization: orgId, accountStatus: 'Active' };
  if (department) userFilter.department = department;
  if (skill) userFilter.skills = { $regex: new RegExp(skill, 'i') };

  const users = await User.find(userFilter)
    .select('fullName employeeId email designation department role skills weeklyCapacityHours availabilityStatus profilePhoto')
    .lean();
  const userIds = users.map((u) => u._id);

  const allocFilter = {
    organization: orgId,
    user: { $in: userIds },
    weekStartKey: bounds.startKey,
  };
  if (projectId) allocFilter.project = projectId;

  const [allocations, projectMembers, attendance, timeLogs, approvedLeaves, activeTasks] = await Promise.all([
    ResourceAllocation.find(allocFilter).populate('project', 'name projectCode status').lean(),
    ProjectMember.find({ organization: orgId, user: { $in: userIds }, isActive: true })
      .populate('project', 'name projectCode status')
      .lean(),
    Attendance.find({
      organization: orgId,
      user: { $in: userIds },
      dateKey: { $gte: bounds.startKey, $lte: bounds.endKey },
    }).lean(),
    TimeLog.find({
      organization: orgId,
      user: { $in: userIds },
      dateKey: { $gte: bounds.startKey, $lte: bounds.endKey },
      ...(projectId ? { project: projectId } : {}),
    }).lean(),
    LeaveRequest.find({
      organization: orgId,
      user: { $in: userIds },
      status: 'Approved',
      startDateKey: { $lte: bounds.endKey },
      endDateKey: { $gte: bounds.startKey },
    }).lean(),
    Task.find({
      organization: orgId,
      assignees: { $in: userIds },
      status: { $in: ['To Do', 'In Progress', 'In Review', 'Blocked'] },
    })
      .select('title taskCode status priority project assignees dueDate')
      .lean(),
  ]);

  const totalWorkingDays = Math.max(1, countWorkingDaysBetween(bounds.startKey, bounds.endKey, workingDays));

  const resources = users.map((u) => {
    const uid = String(u._id);
    const userAllocs = allocations.filter((a) => String(a.user) === uid);
    const userPMs = projectMembers.filter((pm) => String(pm.user) === uid);

    // Leave days falling in this window
    const userLeaves = approvedLeaves.filter((lv) => String(lv.user) === uid);
    let leaveDays = 0;
    const leaveDates = [];
    for (const lv of userLeaves) {
      const s = lv.startDateKey > bounds.startKey ? lv.startDateKey : bounds.startKey;
      const e = lv.endDateKey < bounds.endKey ? lv.endDateKey : bounds.endKey;
      if (lv.durationType === 'Half Day') {
        leaveDays += 0.5;
      } else {
        leaveDays += countWorkingDaysBetween(s, e, workingDays);
      }
      leaveDates.push({ startDateKey: lv.startDateKey, endDateKey: lv.endDateKey, durationType: lv.durationType });
    }

    const weeklyCapacity = Number(u.weeklyCapacityHours) || standardHoursPerDay * totalWorkingDays;
    const dailyCap = weeklyCapacity / totalWorkingDays;
    const availableHours = Math.max(0, Math.round((weeklyCapacity - leaveDays * dailyCap) * 100) / 100);

    // Use explicit weekly allocations if present, otherwise fallback to active ProjectMember allocations
    const assignedProjectBreakdown =
      userAllocs.length > 0
        ? userAllocs.map((a) => ({
            projectId: a.project?._id,
            projectName: a.project?.name || 'Project',
            projectCode: a.project?.projectCode || '',
            allocatedHours: Number(a.allocatedHours) || 0,
            allocationId: a._id,
            source: 'weekly',
          }))
        : userPMs
            .filter((pm) => !projectId || String(pm.project?._id) === String(projectId))
            .map((pm) => ({
              projectId: pm.project?._id,
              projectName: pm.project?.name || 'Project',
              projectCode: pm.project?.projectCode || '',
              allocatedHours: Number(pm.allocatedHoursPerWeek) || 0,
              source: 'default',
            }));

    const assignedHours = Math.round(assignedProjectBreakdown.reduce((s, p) => s + p.allocatedHours, 0) * 100) / 100;

    const timeLogHours = timeLogs.filter((t) => String(t.user) === uid).reduce((s, t) => s + (Number(t.hours) || 0), 0);
    const attHours = attendance
      .filter((a) => String(a.user) === uid)
      .reduce((s, a) => s + (Number(a.totalWorkingHours) || 0), 0);
    const loggedHours = Math.round(Math.max(timeLogHours, attHours) * 100) / 100;

    const allocationPercentage = safePercentage(assignedHours, availableHours);
    const utilizationPercentage = safePercentage(loggedHours, availableHours);
    const status = availableHours === 0 ? 'On Leave' : getUtilizationStatus(allocationPercentage, utilizationPercentage);

    const userTasks = activeTasks.filter((t) => t.assignees.some((a) => String(a) === uid));

    return {
      user: u,
      weekStartKey: bounds.startKey,
      weekEndKey: bounds.endKey,
      weeklyCapacityHours: weeklyCapacity,
      leaveDays,
      leaveDates,
      availableHours,
      assignedHours,
      loggedHours,
      allocationPercentage,
      utilizationPercentage,
      status,
      projectAllocations: assignedProjectBreakdown,
      activeTaskCount: userTasks.length,
    };
  });

  const summary = {
    weekStartKey: bounds.startKey,
    weekEndKey: bounds.endKey,
    totalMembers: resources.length,
    overallocatedCount: resources.filter((r) => r.status === 'Overallocated').length,
    underallocatedCount: resources.filter((r) => r.status === 'Underallocated').length,
    optimalCount: resources.filter((r) => r.status === 'Optimal' || r.status === 'Balanced').length,
    onLeaveCount: resources.filter((r) => r.status === 'On Leave').length,
    avgAllocationPercentage:
      resources.length > 0
        ? Math.round((resources.reduce((s, r) => s + r.allocationPercentage, 0) / resources.length) * 10) / 10
        : 0,
    avgUtilizationPercentage:
      resources.length > 0
        ? Math.round((resources.reduce((s, r) => s + r.utilizationPercentage, 0) / resources.length) * 10) / 10
        : 0,
    totalAvailableHours: Math.round(resources.reduce((s, r) => s + r.availableHours, 0) * 100) / 100,
    totalAssignedHours: Math.round(resources.reduce((s, r) => s + r.assignedHours, 0) * 100) / 100,
    totalLoggedHours: Math.round(resources.reduce((s, r) => s + r.loggedHours, 0) * 100) / 100,
  };

  return { summary, resources };
}

module.exports = { computeResourceUtilization, safePercentage };

