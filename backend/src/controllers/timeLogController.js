const TimeLog = require('../models/TimeLog');
const Task = require('../models/Task');
const { ROLES } = require('../constants/roles');
const { AppError, asyncHandler } = require('../middleware/errorHandler');
const { canAccessProject } = require('../middleware/authorize');
const { sendSuccess } = require('../utils/apiResponse');
const { getDateKey } = require('../utils/dateUtils');
const { recalculateProjectProgress } = require('../services/projectProgressService');

const listTimeLogs = asyncHandler(async (req, res) => {
  const { project, user, task, startDate, endDate } = req.query;
  const filter = { organization: req.orgId };
  if (req.user.role === ROLES.MEMBER) filter.user = req.user._id;
  else if (user) filter.user = user;
  if (project) filter.project = project;
  if (task) filter.task = task;
  if (startDate || endDate) {
    filter.dateKey = {};
    if (startDate) filter.dateKey.$gte = startDate;
    if (endDate) filter.dateKey.$lte = endDate;
  }

  const logs = await TimeLog.find(filter)
    .populate('user', 'fullName employeeId')
    .populate('project', 'name projectCode')
    .populate('task', 'taskCode title')
    .sort({ dateKey: -1, createdAt: -1 })
    .limit(200)
    .lean();

  return sendSuccess(res, logs, 'Time logs fetched.');
});

const createTimeLog = asyncHandler(async (req, res) => {
  const { project, task = null, dateKey, hours, description = '', billable = true } = req.body;
  const allowed = await canAccessProject(req.user, project);
  if (!allowed) throw new AppError('You are not assigned to this project.', 403);

  const hrs = Number(hours);
  if (!hrs || hrs <= 0 || hrs > 24) throw new AppError('Hours must be between 0.05 and 24.', 400);

  const log = await TimeLog.create({
    organization: req.orgId,
    user: req.user._id,
    project,
    task: task || null,
    dateKey: dateKey || getDateKey(new Date(), req.orgTimezone),
    hours: hrs,
    description,
    billable: Boolean(billable),
    source: 'manual',
  });

  if (task) {
    await Task.findOneAndUpdate({ _id: task, organization: req.orgId }, { $inc: { actualHours: hrs } });
  }
  await recalculateProjectProgress(project);
  return sendSuccess(res, log, 'Time logged.', 201);
});

const deleteTimeLog = asyncHandler(async (req, res) => {
  const log = await TimeLog.findOne({ _id: req.params.id, organization: req.orgId });
  if (!log) throw new AppError('Time log not found.', 404);
  if (String(log.user) !== String(req.user._id) && req.user.role !== ROLES.ADMIN) {
    throw new AppError('Not authorized to delete this time log.', 403);
  }
  await log.deleteOne();
  await recalculateProjectProgress(log.project);
  return sendSuccess(res, null, 'Time log deleted.');
});

module.exports = { listTimeLogs, createTimeLog, deleteTimeLog };

