const Task = require('../models/Task');
const TaskHistory = require('../models/TaskHistory');
const Project = require('../models/Project');
const { ROLES } = require('../constants/roles');
const { AppError, asyncHandler } = require('../middleware/errorHandler');
const { getAccessibleProjectIds, canAccessProject } = require('../middleware/authorize');
const { sendSuccess } = require('../utils/apiResponse');
const { parsePagination, buildMeta } = require('../utils/pagination');
const { generateCode } = require('../utils/crypto');
const { recalculateProjectProgress } = require('../services/projectProgressService');
const { logAudit } = require('../services/auditService');
const { notifyMany } = require('../services/notificationService');

async function recordHistory({ orgId, taskId, actorId, action, field = '', oldValue = null, newValue = null, note = '' }) {
  await TaskHistory.create({
    organization: orgId,
    task: taskId,
    actor: actorId,
    action,
    field,
    oldValue,
    newValue,
    note,
  });
}

const listTasks = asyncHandler(async (req, res) => {
  const { search, project, assignee, status, priority, overdue, myTasks } = req.query;
  const { page, limit, skip, sort } = parsePagination(req.query, { page: 1, limit: 50, maxLimit: 200 });

  const filter = { organization: req.orgId };
  if (req.user.role !== ROLES.ADMIN) {
    const projectIds = await getAccessibleProjectIds(req.user);
    filter.$and = [
      { $or: [{ project: { $in: projectIds } }, { assignees: req.user._id }] },
    ];
    if (req.user.role === ROLES.MEMBER && myTasks !== 'false' && !project) {
      filter.assignees = req.user._id;
    }
  }

  if (myTasks === 'true') filter.assignees = req.user._id;
  if (project) filter.project = project;
  if (assignee) filter.assignees = assignee;
  if (status) filter.status = status;
  if (priority) filter.priority = priority;
  if (overdue === 'true') {
    filter.dueDate = { $lt: new Date() };
    filter.status = { $nin: ['Completed', 'Cancelled'] };
  }
  if (search) {
    const rx = new RegExp(search.trim(), 'i');
    filter.$or = [{ title: rx }, { taskCode: rx }, { description: rx }, { tags: rx }];
  }

  const [tasks, total] = await Promise.all([
    Task.find(filter)
      .populate('project', 'name projectCode status')
      .populate('assignees', 'fullName employeeId profilePhoto designation')
      .populate('assignedBy', 'fullName email')
      .populate('milestone', 'title dueDate')
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .lean(),
    Task.countDocuments(filter),
  ]);

  return sendSuccess(res, tasks, 'Tasks fetched.', 200, buildMeta(total, page, limit));
});

const getTaskById = asyncHandler(async (req, res) => {
  const task = await Task.findOne({ _id: req.params.id, organization: req.orgId })
    .populate('project', 'name projectCode projectManager')
    .populate('assignees', 'fullName employeeId email profilePhoto designation')
    .populate('assignedBy', 'fullName email')
    .populate('reviewedBy', 'fullName email')
    .populate('comments.author', 'fullName profilePhoto role')
    .populate('dependencies', 'taskCode title status')
    .lean();
  if (!task) throw new AppError('Task not found.', 404);

  const isAssignee = task.assignees.some((a) => String(a._id) === String(req.user._id));
  const allowedProject = await canAccessProject(req.user, task.project._id);
  if (!isAssignee && !allowedProject) {
    throw new AppError('You do not have access to this task.', 403);
  }

  const history = await TaskHistory.find({ organization: req.orgId, task: task._id })
    .populate('actor', 'fullName role profilePhoto')
    .sort({ createdAt: -1 })
    .lean();

  return sendSuccess(res, { task, history });
});

const createTask = asyncHandler(async (req, res) => {
  const {
    title,
    description = '',
    project,
    milestone = null,
    assignees = [],
    startDate = new Date(),
    dueDate,
    estimatedHours = 0,
    priority = 'Medium',
    status = 'To Do',
    tags = [],
    dependencies = [],
    acceptanceCriteria = [],
  } = req.body;

  const proj = await Project.findOne({ _id: project, organization: req.orgId });
  if (!proj) throw new AppError('Project not found.', 404);

  const isProjManager = req.user.role === ROLES.MANAGER && String(proj.projectManager) === String(req.user._id);
  if (req.user.role !== ROLES.ADMIN && !isProjManager && !req.user.permissions?.canManageTasks) {
    throw new AppError('You do not have permission to create tasks in this project.', 403);
  }

  const task = await Task.create({
    organization: req.orgId,
    taskCode: req.body.taskCode || generateCode('TSK', 5),
    title: title.trim(),
    description,
    project: proj._id,
    milestone: milestone || null,
    assignees: Array.isArray(assignees) ? assignees : [],
    assignedBy: req.user._id,
    startDate,
    dueDate,
    estimatedHours: Number(estimatedHours) || 0,
    priority,
    status,
    progressPercentage: status === 'Completed' ? 100 : 0,
    tags: Array.isArray(tags) ? tags : String(tags).split(',').map((s) => s.trim()).filter(Boolean),
    dependencies: Array.isArray(dependencies) ? dependencies : [],
    acceptanceCriteria: Array.isArray(acceptanceCriteria)
      ? acceptanceCriteria
      : String(acceptanceCriteria).split('\n').map((s) => s.trim()).filter(Boolean),
  });

  await recordHistory({
    orgId: req.orgId,
    taskId: task._id,
    actorId: req.user._id,
    action: 'Created',
    note: `Task "${task.title}" created and assigned.`,
  });

  if (task.assignees.length > 0) {
    await notifyMany(task.assignees, {
      organization: req.orgId,
      type: 'task_assigned',
      title: 'New Task Assigned',
      message: `You were assigned "${task.title}" (${task.taskCode}) in ${proj.name}.`,
      relatedEntityType: 'task',
      relatedEntityId: task._id,
      actionUrl: '/tasks',
    });
  }

  await recalculateProjectProgress(proj._id);
  await logAudit({
    organization: req.orgId,
    actor: req.user,
    action: 'TASK_CREATED',
    entityType: 'Task',
    entityId: task._id,
    description: `Created task "${task.title}" (${task.taskCode}) in ${proj.name}.`,
    req,
  });

  const populated = await Task.findById(task._id)
    .populate('project', 'name projectCode')
    .populate('assignees', 'fullName employeeId profilePhoto')
    .lean();

  return sendSuccess(res, populated, 'Task created successfully.', 201);
});

const updateTask = asyncHandler(async (req, res) => {
  const task = await Task.findOne({ _id: req.params.id, organization: req.orgId });
  if (!task) throw new AppError('Task not found.', 404);

  const isAssignee = task.assignees.some((a) => String(a) === String(req.user._id));
  const isAdmin = req.user.role === ROLES.ADMIN;
  const isManager = req.user.role === ROLES.MANAGER;

  if (!isAdmin && !isManager && !isAssignee) {
    throw new AppError('You do not have permission to update this task.', 403);
  }

  // Members can update progress, status (except final approval of Completed if not allowed), actualHours, blocker info
  const memberFields = ['status', 'progressPercentage', 'actualHours', 'blockerReason', 'expectedResolutionDate'];
  const managerFields = [
    'title',
    'description',
    'milestone',
    'assignees',
    'startDate',
    'dueDate',
    'estimatedHours',
    'priority',
    'tags',
    'dependencies',
    'acceptanceCriteria',
    'order',
  ];

  // Enforce blocker reason when moving to Blocked
  if (req.body.status === 'Blocked') {
    const reason = (req.body.blockerReason ?? task.blockerReason ?? '').trim();
    if (!reason) {
      throw new AppError('Please provide a blocker or delay reason when marking a task as Blocked.', 400);
    }
  }

  const allowed = isAdmin || isManager ? [...memberFields, ...managerFields] : memberFields;
  const changes = [];

  for (const field of allowed) {
    if (req.body[field] === undefined) continue;
    const oldVal = task[field];
    let newVal = req.body[field];
    if (field === 'status' && !isAdmin && !isManager && newVal === 'Completed') {
      // Route member completion to In Review for approval
      newVal = 'In Review';
      task.reviewStatus = 'Pending Review';
    }
    if (String(oldVal) !== String(newVal)) {
      changes.push({ field, oldValue: oldVal, newValue: newVal });
      task[field] = newVal;
    }
  }

  if (task.status === 'Completed') {
    task.progressPercentage = 100;
    if (!task.completionDate) task.completionDate = new Date();
  } else if (task.status === 'In Review') {
    task.reviewStatus = 'Pending Review';
    if (task.progressPercentage < 90) task.progressPercentage = 90;
  }

  await task.save();

  for (const ch of changes) {
    await recordHistory({
      orgId: req.orgId,
      taskId: task._id,
      actorId: req.user._id,
      action: `Updated ${ch.field}`,
      field: ch.field,
      oldValue: ch.oldValue,
      newValue: ch.newValue,
    });
  }

  await recalculateProjectProgress(task.project);

  const populated = await Task.findById(task._id)
    .populate('project', 'name projectCode')
    .populate('assignees', 'fullName employeeId profilePhoto')
    .lean();

  return sendSuccess(res, populated, 'Task updated successfully.');
});

const reviewTask = asyncHandler(async (req, res) => {
  const { decision, feedback = '' } = req.body; // 'approve' | 'changes_requested'
  const task = await Task.findOne({ _id: req.params.id, organization: req.orgId });
  if (!task) throw new AppError('Task not found.', 404);

  if (decision === 'approve') {
    task.status = 'Completed';
    task.progressPercentage = 100;
    task.reviewStatus = 'Approved';
    task.completionDate = new Date();
  } else if (decision === 'changes_requested') {
    task.status = 'In Progress';
    task.reviewStatus = 'Changes Requested';
  } else {
    throw new AppError('Invalid review decision. Use "approve" or "changes_requested".', 400);
  }

  task.reviewFeedback = feedback;
  task.reviewedBy = req.user._id;
  task.reviewedAt = new Date();
  await task.save();

  await recordHistory({
    orgId: req.orgId,
    taskId: task._id,
    actorId: req.user._id,
    action: decision === 'approve' ? 'Review Approved' : 'Changes Requested',
    note: feedback,
  });

  await notifyMany(task.assignees, {
    organization: req.orgId,
    type: 'task_review',
    title: decision === 'approve' ? 'Task Approved' : 'Task Changes Requested',
    message: `"${task.title}" (${task.taskCode}): ${decision === 'approve' ? 'Approved and marked Completed.' : `Changes requested: ${feedback}`}`,
    relatedEntityType: 'task',
    relatedEntityId: task._id,
    actionUrl: '/tasks',
  });

  await recalculateProjectProgress(task.project);
  await logAudit({
    organization: req.orgId,
    actor: req.user,
    action: 'TASK_REVIEWED',
    entityType: 'Task',
    entityId: task._id,
    description: `Task ${task.taskCode} review decision: ${decision}.`,
    req,
  });

  return sendSuccess(res, task, decision === 'approve' ? 'Task approved and completed.' : 'Changes requested.');
});

const addTaskComment = asyncHandler(async (req, res) => {
  const { text } = req.body;
  if (!text || !text.trim()) throw new AppError('Comment text is required.', 400);

  const task = await Task.findOne({ _id: req.params.id, organization: req.orgId });
  if (!task) throw new AppError('Task not found.', 404);

  task.comments.push({ author: req.user._id, text: text.trim() });
  await task.save();

  await recordHistory({
    orgId: req.orgId,
    taskId: task._id,
    actorId: req.user._id,
    action: 'Comment Added',
    note: text.trim().slice(0, 120),
  });

  const updated = await Task.findById(task._id).populate('comments.author', 'fullName profilePhoto role').lean();
  return sendSuccess(res, updated.comments, 'Comment added.', 201);
});

const deleteTask = asyncHandler(async (req, res) => {
  const task = await Task.findOneAndDelete({ _id: req.params.id, organization: req.orgId });
  if (!task) throw new AppError('Task not found.', 404);
  await recalculateProjectProgress(task.project);

  await logAudit({
    organization: req.orgId,
    actor: req.user,
    action: 'TASK_DELETED',
    entityType: 'Task',
    entityId: task._id,
    description: `Deleted task ${task.taskCode} - ${task.title}.`,
    req,
  });

  return sendSuccess(res, null, 'Task deleted.');
});

module.exports = { listTasks, getTaskById, createTask, updateTask, reviewTask, addTaskComment, deleteTask };

