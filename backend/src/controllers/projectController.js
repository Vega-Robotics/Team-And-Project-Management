const Project = require('../models/Project');
const ProjectMember = require('../models/ProjectMember');
const Milestone = require('../models/Milestone');
const Task = require('../models/Task');
const Attendance = require('../models/Attendance');
const TimeLog = require('../models/TimeLog');
const DailyUpdate = require('../models/DailyUpdate');
const Document = require('../models/Document');
const Payment = require('../models/Payment');
const AuditLog = require('../models/AuditLog');
const { ROLES } = require('../constants/roles');
const { AppError, asyncHandler } = require('../middleware/errorHandler');
const { canAccessProject, canUserAccessPayments } = require('../middleware/authorize');
const { sendSuccess } = require('../utils/apiResponse');
const { parsePagination, buildMeta } = require('../utils/pagination');
const { generateCode } = require('../utils/crypto');
const { recalculateProjectProgress } = require('../services/projectProgressService');
const { logAudit } = require('../services/auditService');
const { notifyMany } = require('../services/notificationService');

const listProjects = asyncHandler(async (req, res) => {
  const { search, status, priority, projectType, department, includeArchived } = req.query;
  const { page, limit, skip, sort } = parsePagination(req.query);

  const filter = { organization: req.orgId };
  if (includeArchived !== 'true') filter.isArchived = false;
  if (status) filter.status = status;
  if (priority) filter.priority = priority;
  if (projectType) filter.projectType = projectType;
  if (department) filter.department = department;
  if (search) {
    const rx = new RegExp(search.trim(), 'i');
    filter.$or = [{ name: rx }, { projectCode: rx }, { clientName: rx }, { description: rx }];
  }

  // Members and managers only see assigned projects unless admin
  if (req.user.role !== ROLES.ADMIN) {
    filter.$and = [
      ...(filter.$and || []),
      { $or: [{ teamMembers: req.user._id }, { projectManager: req.user._id }] },
    ];
  }

  const [projects, total] = await Promise.all([
    Project.find(filter)
      .populate('projectManager', 'fullName employeeId email profilePhoto')
      .populate('teamMembers', 'fullName employeeId profilePhoto designation')
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .lean(),
    Project.countDocuments(filter),
  ]);

  const projectIds = projects.map((p) => p._id);
  const taskStats = await Task.aggregate([
    { $match: { organization: req.orgId, project: { $in: projectIds }, status: { $ne: 'Cancelled' } } },
    {
      $group: {
        _id: '$project',
        total: { $sum: 1 },
        completed: { $sum: { $cond: [{ $eq: ['$status', 'Completed'] }, 1, 0] } },
        blocked: { $sum: { $cond: [{ $eq: ['$status', 'Blocked'] }, 1, 0] } },
      },
    },
  ]);
  const statMap = new Map(taskStats.map((s) => [String(s._id), s]));

  const enriched = projects.map((p) => {
    const st = statMap.get(String(p._id)) || { total: 0, completed: 0, blocked: 0 };
    // Hide budget from unauthorized users
    const copy = { ...p, taskCounts: { total: st.total, completed: st.completed, blocked: st.blocked } };
    if (!canUserAccessPayments(req.user)) {
      delete copy.budget;
    }
    return copy;
  });

  return sendSuccess(res, enriched, 'Projects fetched.', 200, buildMeta(total, page, limit));
});

const getProjectById = asyncHandler(async (req, res) => {
  const projectId = req.params.id;
  const allowed = await canAccessProject(req.user, projectId);
  if (!allowed) throw new AppError('You do not have access to this project.', 403);

  const project = await Project.findOne({ _id: projectId, organization: req.orgId })
    .populate('projectManager', 'fullName employeeId email profilePhoto designation')
    .populate('teamMembers', 'fullName employeeId email profilePhoto designation department skills')
    .populate('createdBy', 'fullName email')
    .lean();
  if (!project) throw new AppError('Project not found.', 404);

  const canSeeFinance = canUserAccessPayments(req.user);
  if (!canSeeFinance) delete project.budget;

  const [memberships, milestones, tasks, timeLogs, attendance, updates, documents, payments, activity] = await Promise.all([
    ProjectMember.find({ organization: req.orgId, project: projectId, isActive: true })
      .populate('user', 'fullName employeeId email profilePhoto designation department weeklyCapacityHours skills')
      .lean(),
    Milestone.find({ organization: req.orgId, project: projectId }).sort({ dueDate: 1 }).lean(),
    Task.find({ organization: req.orgId, project: projectId })
      .populate('assignees', 'fullName employeeId profilePhoto')
      .populate('assignedBy', 'fullName')
      .sort({ dueDate: 1 })
      .lean(),
    TimeLog.find({ organization: req.orgId, project: projectId })
      .populate('user', 'fullName employeeId')
      .populate('task', 'taskCode title')
      .sort({ dateKey: -1 })
      .limit(100)
      .lean(),
    Attendance.find({ organization: req.orgId, project: projectId })
      .populate('user', 'fullName employeeId')
      .sort({ dateKey: -1 })
      .limit(100)
      .lean(),
    DailyUpdate.find({ organization: req.orgId, project: projectId })
      .populate('user', 'fullName employeeId profilePhoto')
      .sort({ dateKey: -1 })
      .limit(60)
      .lean(),
    Document.find({
      organization: req.orgId,
      project: projectId,
      isArchived: false,
      ...(req.user.role === ROLES.MEMBER ? { accessLevel: 'project' } : {}),
    })
      .populate('uploadedBy', 'fullName')
      .sort({ createdAt: -1 })
      .lean(),
    canSeeFinance
      ? Payment.find({ organization: req.orgId, project: projectId }).populate('user', 'fullName employeeId').sort({ createdAt: -1 }).lean()
      : Promise.resolve([]),
    AuditLog.find({ organization: req.orgId, entityId: String(projectId) }).sort({ createdAt: -1 }).limit(50).lean(),
  ]);

  return sendSuccess(res, {
    project,
    memberships,
    milestones,
    tasks,
    timeLogs,
    attendance,
    updates,
    documents,
    payments,
    activity,
  });
});

const createProject = asyncHandler(async (req, res) => {
  const {
    name,
    description = '',
    clientName = '',
    projectType = 'Software',
    department = 'Engineering - Software',
    projectManager = null,
    teamMembers = [],
    startDate,
    expectedCompletionDate,
    priority = 'Medium',
    status = 'Planning',
    budget = 0,
    currency = 'INR',
    estimatedHours = 0,
    technologies = [],
    deliverables = [],
    requirements = '',
    risksAndDependencies = '',
    progressMode = 'tasks',
  } = req.body;

  const uniqueMembers = [...new Set([...(teamMembers || []).map(String), ...(projectManager ? [String(projectManager)] : [])])];

  const project = await Project.create({
    organization: req.orgId,
    projectCode: req.body.projectCode || generateCode('PRJ', 5),
    name: name.trim(),
    description,
    clientName,
    projectType,
    department,
    projectManager: projectManager || null,
    teamMembers: uniqueMembers,
    startDate,
    expectedCompletionDate,
    priority,
    status,
    budget: Number(budget) || 0,
    currency,
    estimatedHours: Number(estimatedHours) || 0,
    technologies: Array.isArray(technologies) ? technologies : String(technologies).split(',').map((s) => s.trim()).filter(Boolean),
    deliverables: Array.isArray(deliverables) ? deliverables : String(deliverables).split(',').map((s) => s.trim()).filter(Boolean),
    requirements,
    risksAndDependencies,
    progressMode,
    createdBy: req.user._id,
  });

  if (uniqueMembers.length > 0) {
    await ProjectMember.insertMany(
      uniqueMembers.map((uid) => ({
        organization: req.orgId,
        project: project._id,
        user: uid,
        projectRole: String(uid) === String(projectManager) ? 'Project Manager' : 'Contributor',
        assignedBy: req.user._id,
      })),
      { ordered: false }
    ).catch(() => {});

    await notifyMany(uniqueMembers, {
      organization: req.orgId,
      type: 'project_assigned',
      title: 'Assigned to New Project',
      message: `You have been assigned to project "${project.name}" (${project.projectCode}).`,
      relatedEntityType: 'project',
      relatedEntityId: project._id,
      actionUrl: `/projects/${project._id}`,
    });
  }

  await logAudit({
    organization: req.orgId,
    actor: req.user,
    action: 'PROJECT_CREATED',
    entityType: 'Project',
    entityId: project._id,
    description: `Created project "${project.name}" (${project.projectCode}).`,
    req,
  });

  return sendSuccess(res, project, 'Project created successfully.', 201);
});

const updateProject = asyncHandler(async (req, res) => {
  const project = await Project.findOne({ _id: req.params.id, organization: req.orgId });
  if (!project) throw new AppError('Project not found.', 404);

  const isManagerOfProject = req.user.role === ROLES.MANAGER && String(project.projectManager) === String(req.user._id);
  if (req.user.role !== ROLES.ADMIN && !isManagerOfProject && !req.user.permissions?.canManageProjects) {
    throw new AppError('You do not have permission to update this project.', 403);
  }

  const allowedFields = [
    'name',
    'description',
    'clientName',
    'projectType',
    'department',
    'projectManager',
    'startDate',
    'expectedCompletionDate',
    'actualCompletionDate',
    'priority',
    'status',
    'budget',
    'currency',
    'estimatedHours',
    'technologies',
    'deliverables',
    'requirements',
    'risksAndDependencies',
    'progressMode',
    'isArchived',
  ];

  for (const field of allowedFields) {
    if (req.body[field] !== undefined) {
      if (field === 'budget' && !canUserAccessPayments(req.user)) continue;
      if ((field === 'technologies' || field === 'deliverables') && !Array.isArray(req.body[field])) {
        project[field] = String(req.body[field]).split(',').map((s) => s.trim()).filter(Boolean);
      } else {
        project[field] = req.body[field] === '' ? null : req.body[field];
      }
    }
  }

  await project.save();
  if (req.body.progressMode) {
    await recalculateProjectProgress(project._id);
  }

  await logAudit({
    organization: req.orgId,
    actor: req.user,
    action: 'PROJECT_UPDATED',
    entityType: 'Project',
    entityId: project._id,
    description: `Updated project "${project.name}".`,
    metadata: { fields: Object.keys(req.body) },
    req,
  });

  return sendSuccess(res, project, 'Project updated successfully.');
});

const archiveProject = asyncHandler(async (req, res) => {
  const project = await Project.findOne({ _id: req.params.id, organization: req.orgId });
  if (!project) throw new AppError('Project not found.', 404);
  project.isArchived = true;
  project.status = 'Archived';
  await project.save();

  await logAudit({
    organization: req.orgId,
    actor: req.user,
    action: 'PROJECT_ARCHIVED',
    entityType: 'Project',
    entityId: project._id,
    description: `Archived project "${project.name}".`,
    req,
  });

  return sendSuccess(res, project, 'Project archived.');
});

const addProjectMember = asyncHandler(async (req, res) => {
  const { userId, projectRole = 'Contributor', allocatedHoursPerWeek = 10 } = req.body;
  const project = await Project.findOne({ _id: req.params.id, organization: req.orgId });
  if (!project) throw new AppError('Project not found.', 404);

  await ProjectMember.findOneAndUpdate(
    { organization: req.orgId, project: project._id, user: userId },
    {
      $set: {
        projectRole,
        allocatedHoursPerWeek: Number(allocatedHoursPerWeek) || 10,
        assignedBy: req.user._id,
        isActive: true,
      },
    },
    { upsert: true, new: true }
  );

  if (!project.teamMembers.some((m) => String(m) === String(userId))) {
    project.teamMembers.push(userId);
    await project.save();
  }

  await notifyMany([userId], {
    organization: req.orgId,
    type: 'project_assigned',
    title: 'Added to Project',
    message: `You were added to "${project.name}" as ${projectRole}.`,
    relatedEntityType: 'project',
    relatedEntityId: project._id,
    actionUrl: `/projects/${project._id}`,
  });

  await logAudit({
    organization: req.orgId,
    actor: req.user,
    action: 'PROJECT_MEMBER_ADDED',
    entityType: 'Project',
    entityId: project._id,
    description: `Added member ${userId} to project "${project.name}".`,
    req,
  });

  return sendSuccess(res, project, 'Member added to project.');
});

const removeProjectMember = asyncHandler(async (req, res) => {
  const { userId } = req.params;
  const project = await Project.findOne({ _id: req.params.id, organization: req.orgId });
  if (!project) throw new AppError('Project not found.', 404);

  project.teamMembers = project.teamMembers.filter((m) => String(m) !== String(userId));
  await project.save();
  await ProjectMember.findOneAndUpdate(
    { organization: req.orgId, project: project._id, user: userId },
    { $set: { isActive: false } }
  );

  await logAudit({
    organization: req.orgId,
    actor: req.user,
    action: 'PROJECT_MEMBER_REMOVED',
    entityType: 'Project',
    entityId: project._id,
    description: `Removed member ${userId} from project "${project.name}".`,
    req,
  });

  return sendSuccess(res, project, 'Member removed from project.');
});

const createMilestone = asyncHandler(async (req, res) => {
  const project = await Project.findOne({ _id: req.params.id, organization: req.orgId });
  if (!project) throw new AppError('Project not found.', 404);

  const milestone = await Milestone.create({
    organization: req.orgId,
    project: project._id,
    title: req.body.title,
    description: req.body.description || '',
    dueDate: req.body.dueDate,
    weight: Number(req.body.weight) || 1,
    status: req.body.status || 'Pending',
    progressPercentage: Number(req.body.progressPercentage) || 0,
    createdBy: req.user._id,
  });

  await recalculateProjectProgress(project._id);
  return sendSuccess(res, milestone, 'Milestone created.', 201);
});

const updateMilestone = asyncHandler(async (req, res) => {
  const milestone = await Milestone.findOne({
    _id: req.params.milestoneId,
    project: req.params.id,
    organization: req.orgId,
  });
  if (!milestone) throw new AppError('Milestone not found.', 404);

  for (const field of ['title', 'description', 'dueDate', 'weight', 'status', 'progressPercentage']) {
    if (req.body[field] !== undefined) milestone[field] = req.body[field];
  }
  if (milestone.status === 'Completed') {
    milestone.progressPercentage = 100;
    if (!milestone.completedAt) milestone.completedAt = new Date();
  }
  await milestone.save();
  await recalculateProjectProgress(req.params.id);
  return sendSuccess(res, milestone, 'Milestone updated.');
});

const deleteMilestone = asyncHandler(async (req, res) => {
  const milestone = await Milestone.findOneAndDelete({
    _id: req.params.milestoneId,
    project: req.params.id,
    organization: req.orgId,
  });
  if (!milestone) throw new AppError('Milestone not found.', 404);
  await recalculateProjectProgress(req.params.id);
  return sendSuccess(res, null, 'Milestone deleted.');
});

module.exports = {
  listProjects,
  getProjectById,
  createProject,
  updateProject,
  archiveProject,
  addProjectMember,
  removeProjectMember,
  createMilestone,
  updateMilestone,
  deleteMilestone,
};

