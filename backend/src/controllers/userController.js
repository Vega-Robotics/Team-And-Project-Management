const bcrypt = require('bcryptjs');
const User = require('../models/User');
const Project = require('../models/Project');
const Task = require('../models/Task');
const Attendance = require('../models/Attendance');
const DailyUpdate = require('../models/DailyUpdate');
const LeaveRequest = require('../models/LeaveRequest');
const Payment = require('../models/Payment');
const Document = require('../models/Document');
const { ROLES, ACCOUNT_STATUS } = require('../constants/roles');
const { AppError, asyncHandler } = require('../middleware/errorHandler');
const { canUserAccessPayments } = require('../middleware/authorize');
const { sendSuccess } = require('../utils/apiResponse');
const { parsePagination, buildMeta } = require('../utils/pagination');
const { generateCode } = require('../utils/crypto');
const { logAudit } = require('../services/auditService');
const { createNotification } = require('../services/notificationService');

const listUsers = asyncHandler(async (req, res) => {
  const { search, role, department, status, employmentType, skill } = req.query;
  const { page, limit, skip, sort } = parsePagination(req.query);

  const filter = { organization: req.orgId };
  if (role) filter.role = role;
  if (department) filter.department = department;
  if (status) filter.accountStatus = status;
  if (employmentType) filter.employmentType = employmentType;
  if (skill) filter.skills = { $regex: new RegExp(skill, 'i') };
  if (search) {
    const rx = new RegExp(search.trim(), 'i');
    filter.$or = [{ fullName: rx }, { email: rx }, { employeeId: rx }, { designation: rx }];
  }

  // Members can only list basic directory info (no payments, leave balances)
  const projection =
    req.user.role === ROLES.ADMIN
      ? '-passwordHash'
      : 'fullName employeeId email designation department role skills availabilityStatus profilePhoto accountStatus weeklyCapacityHours employmentType experienceLevel joiningDate';

  const [items, total] = await Promise.all([
    User.find(filter)
      .select(projection)
      .populate('reportingManager', 'fullName employeeId designation')
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .lean(),
    User.countDocuments(filter),
  ]);

  // Attach project & active task counts
  const userIds = items.map((u) => u._id);
  const [projects, taskAgg] = await Promise.all([
    Project.find({ organization: req.orgId, teamMembers: { $in: userIds } }).select('name projectCode teamMembers').lean(),
    Task.aggregate([
      { $match: { organization: req.orgId, assignees: { $in: userIds }, status: { $ne: 'Cancelled' } } },
      { $unwind: '$assignees' },
      { $match: { assignees: { $in: userIds } } },
      {
        $group: {
          _id: '$assignees',
          total: { $sum: 1 },
          completed: { $sum: { $cond: [{ $eq: ['$status', 'Completed'] }, 1, 0] } },
          active: { $sum: { $cond: [{ $in: ['$status', ['To Do', 'In Progress', 'In Review', 'Blocked']] }, 1, 0] } },
        },
      },
    ]),
  ]);

  const taskMap = new Map(taskAgg.map((t) => [String(t._id), t]));
  const enriched = items.map((u) => {
    const uid = String(u._id);
    const assignedProjects = projects.filter((p) => (p.teamMembers || []).some((m) => String(m) === uid));
    const tc = taskMap.get(uid) || { total: 0, completed: 0, active: 0 };
    return {
      ...u,
      assignedProjectsCount: assignedProjects.length,
      assignedProjects: assignedProjects.map((p) => ({ _id: p._id, name: p.name, projectCode: p.projectCode })),
      taskStats: { total: tc.total, completed: tc.completed, active: tc.active },
    };
  });

  return sendSuccess(res, enriched, 'Users fetched.', 200, buildMeta(total, page, limit));
});

const getUserById = asyncHandler(async (req, res) => {
  const targetId = req.params.id;
  const isSelf = String(req.user._id) === String(targetId);
  const isAdmin = req.user.role === ROLES.ADMIN;
  const isManager = req.user.role === ROLES.MANAGER;

  if (!isSelf && !isAdmin && !isManager) {
    throw new AppError('You are not authorized to view this member profile.', 403);
  }

  const user = await User.findOne({ _id: targetId, organization: req.orgId })
    .populate('reportingManager', 'fullName employeeId designation email')
    .lean();
  if (!user) throw new AppError('Member not found.', 404);

  const canSeeFinancials = isAdmin || isSelf || canUserAccessPayments(req.user);
  const canSeeLeaves = isAdmin || isSelf || Boolean(req.user.permissions?.canApproveLeave);

  if (!canSeeFinancials) {
    delete user.paymentArrangement;
  }
  if (!canSeeLeaves) {
    delete user.leaveBalances;
  }

  const [projects, tasks, attendance, updates, leaves, payments, documents] = await Promise.all([
    Project.find({ organization: req.orgId, $or: [{ teamMembers: targetId }, { projectManager: targetId }] })
      .select('name projectCode status progressPercentage priority startDate expectedCompletionDate')
      .lean(),
    Task.find({ organization: req.orgId, assignees: targetId })
      .populate('project', 'name projectCode')
      .sort({ dueDate: 1 })
      .limit(100)
      .lean(),
    Attendance.find({ organization: req.orgId, user: targetId }).sort({ dateKey: -1 }).limit(60).lean(),
    DailyUpdate.find({ organization: req.orgId, user: targetId })
      .populate('project', 'name projectCode')
      .sort({ dateKey: -1 })
      .limit(60)
      .lean(),
    canSeeLeaves
      ? LeaveRequest.find({ organization: req.orgId, user: targetId }).sort({ createdAt: -1 }).limit(50).lean()
      : Promise.resolve([]),
    canSeeFinancials
      ? Payment.find({
          organization: req.orgId,
          user: targetId,
          ...(!isAdmin && !canUserAccessPayments(req.user) ? { isVisibleToMember: true } : {}),
        })
          .populate('project', 'name projectCode')
          .sort({ createdAt: -1 })
          .limit(50)
          .lean()
      : Promise.resolve([]),
    Document.find({
      organization: req.orgId,
      isArchived: false,
      $or: [{ uploadedBy: targetId }],
    })
      .populate('project', 'name projectCode')
      .sort({ createdAt: -1 })
      .limit(30)
      .lean(),
  ]);

  return sendSuccess(res, {
    user,
    projects,
    tasks,
    attendance,
    updates,
    leaves,
    payments,
    documents,
  });
});

const createUser = asyncHandler(async (req, res) => {
  const {
    fullName,
    email,
    password,
    phone = '',
    designation = 'Team Member',
    department = 'Engineering - Software',
    role = ROLES.MEMBER,
    permissions = {},
    skills = [],
    experienceLevel = 'Mid',
    employmentType = 'Full-time',
    reportingManager = null,
    weeklyCapacityHours = 40,
    joiningDate = new Date(),
    paymentArrangement = undefined,
    accountStatus = ACCOUNT_STATUS.ACTIVE,
  } = req.body;

  const normalizedEmail = String(email).toLowerCase().trim();
  const existing = await User.findOne({ email: normalizedEmail });
  if (existing) throw new AppError('A user with this email already exists.', 409);

  const passwordHash = await bcrypt.hash(password || 'Welcome@12345', 12);
  const user = await User.create({
    organization: req.orgId,
    employeeId: req.body.employeeId || generateCode('EMP', 5),
    fullName: fullName.trim(),
    email: normalizedEmail,
    passwordHash,
    phone,
    designation,
    department,
    role,
    permissions,
    skills: Array.isArray(skills) ? skills : String(skills).split(',').map((s) => s.trim()).filter(Boolean),
    experienceLevel,
    employmentType,
    reportingManager: reportingManager || null,
    weeklyCapacityHours: Number(weeklyCapacityHours) || 40,
    joiningDate,
    paymentArrangement: paymentArrangement || undefined,
    accountStatus,
    emailVerified: true,
  });

  await logAudit({
    organization: req.orgId,
    actor: req.user,
    action: 'USER_CREATED',
    entityType: 'User',
    entityId: user._id,
    description: `Admin created user ${user.fullName} (${user.role}).`,
    req,
  });

  return sendSuccess(res, user.toSafeJSON(), 'Team member created successfully.', 201);
});

const updateUser = asyncHandler(async (req, res) => {
  const targetId = req.params.id;
  const isSelf = String(req.user._id) === String(targetId);
  const isAdmin = req.user.role === ROLES.ADMIN;

  if (!isAdmin && !isSelf) {
    throw new AppError('You are not authorized to update this user.', 403);
  }

  const user = await User.findOne({ _id: targetId, organization: req.orgId });
  if (!user) throw new AppError('User not found.', 404);

  // Fields anyone can edit on their own profile
  const selfEditable = ['fullName', 'phone', 'profilePhoto', 'bio', 'availabilityStatus', 'skills'];
  // Fields only Admin can edit
  const adminEditable = [
    'employeeId',
    'designation',
    'department',
    'role',
    'permissions',
    'experienceLevel',
    'employmentType',
    'reportingManager',
    'weeklyCapacityHours',
    'joiningDate',
    'paymentArrangement',
    'leaveBalances',
  ];

  for (const field of selfEditable) {
    if (req.body[field] !== undefined) {
      if (field === 'skills' && !Array.isArray(req.body[field])) {
        user.skills = String(req.body[field]).split(',').map((s) => s.trim()).filter(Boolean);
      } else {
        user[field] = req.body[field];
      }
    }
  }

  let permissionsChanged = false;
  if (isAdmin) {
    for (const field of adminEditable) {
      if (req.body[field] !== undefined) {
        if (field === 'role' || field === 'permissions') permissionsChanged = true;
        user[field] = req.body[field] === '' ? null : req.body[field];
      }
    }
  }

  await user.save();

  await logAudit({
    organization: req.orgId,
    actor: req.user,
    action: permissionsChanged ? 'USER_PERMISSIONS_UPDATED' : 'USER_UPDATED',
    entityType: 'User',
    entityId: user._id,
    description: `Updated profile for ${user.fullName}.`,
    metadata: { updatedFields: Object.keys(req.body) },
    req,
  });

  return sendSuccess(res, user.toSafeJSON(), 'Profile updated successfully.');
});

const updateUserStatus = asyncHandler(async (req, res) => {
  const { status } = req.body;
  if (!Object.values(ACCOUNT_STATUS).includes(status)) {
    throw new AppError('Invalid account status.', 400);
  }
  const user = await User.findOne({ _id: req.params.id, organization: req.orgId });
  if (!user) throw new AppError('User not found.', 404);
  if (String(user._id) === String(req.user._id) && status !== ACCOUNT_STATUS.ACTIVE) {
    throw new AppError('You cannot deactivate or suspend your own admin account.', 400);
  }

  const prevStatus = user.accountStatus;
  user.accountStatus = status;
  if (status !== ACCOUNT_STATUS.ACTIVE) {
    user.tokenVersion = (user.tokenVersion || 0) + 1;
  }
  await user.save();

  await createNotification({
    organization: req.orgId,
    recipient: user._id,
    type: 'account_status',
    title: 'Account Status Updated',
    message: `Your account status has been changed from ${prevStatus} to ${status}.`,
    relatedEntityType: 'user',
    relatedEntityId: user._id,
  });

  await logAudit({
    organization: req.orgId,
    actor: req.user,
    action: 'USER_STATUS_CHANGED',
    entityType: 'User',
    entityId: user._id,
    description: `Changed ${user.fullName} status from ${prevStatus} to ${status}.`,
    req,
  });

  return sendSuccess(res, user.toSafeJSON(), `Account status updated to ${status}.`);
});

module.exports = { listUsers, getUserById, createUser, updateUser, updateUserStatus };

