const DailyUpdate = require('../models/DailyUpdate');
const TimeLog = require('../models/TimeLog');
const User = require('../models/User');
const { ROLES } = require('../constants/roles');
const { AppError, asyncHandler } = require('../middleware/errorHandler');
const { canAccessProject } = require('../middleware/authorize');
const { sendSuccess } = require('../utils/apiResponse');
const { parsePagination, buildMeta } = require('../utils/pagination');
const { getDateKey } = require('../utils/dateUtils');
const { createNotification } = require('../services/notificationService');

const listDailyUpdates = asyncHandler(async (req, res) => {
  const { project, user, dateKey, startDate, endDate, status, reportType } = req.query;
  const { page, limit, skip } = parsePagination(req.query, { page: 1, limit: 30, maxLimit: 100 });

  const filter = { organization: req.orgId };
  if (req.user.role === ROLES.MEMBER) filter.user = req.user._id;
  else if (user) filter.user = user;
  if (project) filter.project = project;
  if (status) filter.status = status;
  if (reportType) filter.reportType = reportType;
  if (dateKey) filter.dateKey = dateKey;
  else if (startDate || endDate) {
    filter.dateKey = {};
    if (startDate) filter.dateKey.$gte = startDate;
    if (endDate) filter.dateKey.$lte = endDate;
  }

  const [updates, total] = await Promise.all([
    DailyUpdate.find(filter)
      .populate('user', 'fullName employeeId department designation profilePhoto')
      .populate('project', 'name projectCode')
      .populate('tasksWorkedOn.task', 'taskCode title status')
      .populate('blockedTasks', 'taskCode title')
      .populate('reviewedBy', 'fullName')
      .sort({ dateKey: -1, updatedAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    DailyUpdate.countDocuments(filter),
  ]);

  // For admin/manager, also compute missing updates for today
  let missingMembers = [];
  if (req.user.role !== ROLES.MEMBER && (!reportType || reportType === 'daily')) {
    const targetDate = dateKey || getDateKey(new Date(), req.orgTimezone);
    const [activeMembers, submittedIds] = await Promise.all([
      User.find({ organization: req.orgId, role: ROLES.MEMBER, accountStatus: 'Active' })
        .select('fullName employeeId department profilePhoto')
        .lean(),
      DailyUpdate.distinct('user', { organization: req.orgId, dateKey: targetDate, reportType: 'daily', status: { $ne: 'Draft' } }),
    ]);
    const submittedSet = new Set(submittedIds.map(String));
    missingMembers = activeMembers.filter((m) => !submittedSet.has(String(m._id)));
  }

  return sendSuccess(res, { updates, missingMembers }, 'Updates fetched.', 200, buildMeta(total, page, limit));
});

const upsertDailyUpdate = asyncHandler(async (req, res) => {
  const {
    project,
    dateKey,
    reportType = 'daily',
    tasksWorkedOn = [],
    workCompletedToday = '',
    workInProgress = '',
    totalHours,
    progressPercentage = 0,
    deliverableLinks = [],
    challengesFaced = '',
    blockedTasks = [],
    reasonForPendingWork = '',
    supportRequired = '',
    planForTomorrow = '',
    submit = true,
  } = req.body;

  const allowed = await canAccessProject(req.user, project);
  if (!allowed) {
    throw new AppError('You cannot submit work updates for a project you are not assigned to.', 403);
  }

  const dk = dateKey || getDateKey(new Date(), req.orgTimezone);
  const taskSum = (tasksWorkedOn || []).reduce((s, t) => s + (Number(t.hoursSpent) || 0), 0);
  const computedTotalHours = totalHours !== undefined && totalHours !== '' ? Number(totalHours) : Math.round(taskSum * 100) / 100;

  const updateData = {
    tasksWorkedOn,
    workCompletedToday,
    workInProgress,
    totalHours: Math.max(0, computedTotalHours),
    progressPercentage: Math.min(100, Math.max(0, Number(progressPercentage) || 0)),
    deliverableLinks: Array.isArray(deliverableLinks)
      ? deliverableLinks.filter(Boolean)
      : String(deliverableLinks).split('\n').map((s) => s.trim()).filter(Boolean),
    challengesFaced,
    blockedTasks,
    reasonForPendingWork,
    supportRequired,
    planForTomorrow,
    status: submit ? 'Submitted' : 'Draft',
    submittedAt: submit ? new Date() : null,
  };

  const doc = await DailyUpdate.findOneAndUpdate(
    { organization: req.orgId, user: req.user._id, project, dateKey: dk, reportType },
    { $set: updateData },
    { upsert: true, new: true, runValidators: true }
  );

  // Sync task hours into TimeLog if submitted and entries exist
  if (submit && Array.isArray(tasksWorkedOn) && tasksWorkedOn.length > 0) {
    await TimeLog.deleteMany({
      organization: req.orgId,
      user: req.user._id,
      project,
      dateKey: dk,
      source: 'daily_update',
    });
    const toInsert = tasksWorkedOn
      .filter((t) => t.task && Number(t.hoursSpent) > 0)
      .map((t) => ({
        organization: req.orgId,
        user: req.user._id,
        project,
        task: t.task,
        dateKey: dk,
        hours: Number(t.hoursSpent),
        description: t.statusUpdate || `Logged via ${reportType} update`,
        source: 'daily_update',
      }));
    if (toInsert.length > 0) await TimeLog.insertMany(toInsert);
  }

  return sendSuccess(res, doc, submit ? 'Work update submitted.' : 'Draft saved.');
});

const reviewDailyUpdate = asyncHandler(async (req, res) => {
  const { decision = 'reviewed', adminComment = '' } = req.body;
  const doc = await DailyUpdate.findOne({ _id: req.params.id, organization: req.orgId });
  if (!doc) throw new AppError('Work update not found.', 404);

  doc.status = decision === 'changes_requested' ? 'Changes Requested' : 'Reviewed';
  doc.adminComment = adminComment;
  doc.reviewedBy = req.user._id;
  doc.reviewedAt = new Date();
  await doc.save();

  await createNotification({
    organization: req.orgId,
    recipient: doc.user,
    type: 'task_review',
    title: doc.status === 'Reviewed' ? 'Work Update Reviewed' : 'Update Changes Requested',
    message: `Your ${doc.reportType} update for ${doc.dateKey}: ${adminComment || doc.status}`,
    relatedEntityType: 'daily_update',
    relatedEntityId: doc._id,
    actionUrl: '/daily-updates',
  });

  return sendSuccess(res, doc, 'Update reviewed.');
});

module.exports = { listDailyUpdates, upsertDailyUpdate, reviewDailyUpdate };

