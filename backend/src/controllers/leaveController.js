const LeaveRequest = require('../models/LeaveRequest');
const Attendance = require('../models/Attendance');
const User = require('../models/User');
const { ROLES } = require('../constants/roles');
const { AppError, asyncHandler } = require('../middleware/errorHandler');
const { canUserApproveLeave } = require('../middleware/authorize');
const { sendSuccess } = require('../utils/apiResponse');
const { countWorkingDaysBetween } = require('../utils/dateUtils');
const { createNotification, notifyMany } = require('../services/notificationService');
const { logAudit } = require('../services/auditService');

const listLeaveRequests = asyncHandler(async (req, res) => {
  const { status, leaveType, user } = req.query;
  const filter = { organization: req.orgId };

  // Strict privacy: members & unauthorized managers see ONLY their own leave requests
  if (!canUserApproveLeave(req.user)) {
    filter.user = req.user._id;
  } else if (user) {
    filter.user = user;
  }
  if (status) filter.status = status;
  if (leaveType) filter.leaveType = leaveType;

  const leaves = await LeaveRequest.find(filter)
    .populate('user', 'fullName employeeId department designation profilePhoto')
    .populate('pendingTasks', 'taskCode title dueDate status')
    .populate('reviewedBy', 'fullName')
    .sort({ createdAt: -1 })
    .lean();

  const myUser = await User.findById(req.user._id).select('leaveBalances').lean();
  return sendSuccess(res, { leaves, leaveBalances: myUser?.leaveBalances || {} }, 'Leave requests fetched.');
});

const getLeaveById = asyncHandler(async (req, res) => {
  const leave = await LeaveRequest.findOne({ _id: req.params.id, organization: req.orgId })
    .populate('user', 'fullName employeeId department')
    .populate('pendingTasks', 'taskCode title dueDate')
    .lean();
  if (!leave) throw new AppError('Leave request not found.', 404);

  if (String(leave.user._id) !== String(req.user._id) && !canUserApproveLeave(req.user)) {
    throw new AppError('You are not authorized to view this private leave request.', 403);
  }
  return sendSuccess(res, leave);
});

const createLeaveRequest = asyncHandler(async (req, res) => {
  const {
    leaveType,
    startDateKey,
    endDateKey,
    durationType = 'Full Day',
    reason,
    handoverNotes = '',
    pendingTasks = [],
  } = req.body;

  if (!startDateKey || !endDateKey) throw new AppError('Start and end dates are required.', 400);
  if (endDateKey < startDateKey) throw new AppError('End date cannot be before start date.', 400);

  // Prevent overlapping approved or pending leave requests for same user
  const overlap = await LeaveRequest.findOne({
    organization: req.orgId,
    user: req.user._id,
    status: { $in: ['Pending', 'Approved'] },
    startDateKey: { $lte: endDateKey },
    endDateKey: { $gte: startDateKey },
  });
  if (overlap) {
    throw new AppError(
      `You already have a ${overlap.status.toLowerCase()} leave request overlapping ${overlap.startDateKey} to ${overlap.endDateKey}.`,
      409
    );
  }

  const workingDays = req.orgSettings?.workingDays || [1, 2, 3, 4, 5];
  const totalDays =
    durationType === 'Half Day' ? 0.5 : Math.max(1, countWorkingDaysBetween(startDateKey, endDateKey, workingDays));

  // Optional leave balance check
  if (req.orgSettings?.enableLeaveBalances && leaveType !== 'Unpaid') {
    const balance = req.user.leaveBalances?.[leaveType] ?? 0;
    if (totalDays > balance) {
      throw new AppError(`Insufficient ${leaveType} leave balance (${balance} days remaining, requested ${totalDays}).`, 400);
    }
  }

  const attachmentUrl = req.file ? `/api/v1/leave-requests/attachment/${req.file.filename}` : '';
  const leave = await LeaveRequest.create({
    organization: req.orgId,
    user: req.user._id,
    leaveType,
    startDateKey,
    endDateKey,
    durationType,
    totalDays,
    reason,
    handoverNotes,
    pendingTasks: Array.isArray(pendingTasks) ? pendingTasks : [],
    attachmentUrl,
    attachmentName: req.file?.originalname || '',
    status: 'Pending',
  });

  // Notify admins privately
  const admins = await User.find({ organization: req.orgId, role: ROLES.ADMIN, accountStatus: 'Active' }).select('_id').lean();
  await notifyMany(
    admins.map((a) => a._id),
    {
      organization: req.orgId,
      type: 'leave_status',
      title: 'New Leave Request',
      message: `${req.user.fullName} requested ${totalDays} day(s) of ${leaveType} leave (${startDateKey} to ${endDateKey}).`,
      relatedEntityType: 'leave',
      relatedEntityId: leave._id,
      actionUrl: '/leave',
    }
  );

  return sendSuccess(res, leave, 'Leave request submitted privately to admin.', 201);
});

const reviewLeaveRequest = asyncHandler(async (req, res) => {
  if (!canUserApproveLeave(req.user)) {
    throw new AppError('You do not have permission to approve or reject leave requests.', 403);
  }
  const { decision, adminResponse = '' } = req.body; // Approved | Rejected
  if (!['Approved', 'Rejected'].includes(decision)) {
    throw new AppError('Decision must be Approved or Rejected.', 400);
  }

  const leave = await LeaveRequest.findOne({ _id: req.params.id, organization: req.orgId });
  if (!leave) throw new AppError('Leave request not found.', 404);
  if (leave.status !== 'Pending') {
    throw new AppError(`Leave request has already been ${leave.status.toLowerCase()}.`, 400);
  }
  if (String(leave.user) === String(req.user._id)) {
    throw new AppError('You cannot approve or reject your own leave request.', 400);
  }

  if (decision === 'Approved') {
    const overlap = await LeaveRequest.findOne({
      _id: { $ne: leave._id },
      organization: req.orgId,
      user: leave.user,
      status: 'Approved',
      startDateKey: { $lte: leave.endDateKey },
      endDateKey: { $gte: leave.startDateKey },
    });
    if (overlap) throw new AppError('Overlaps with another approved leave request.', 409);

    // Reflect in Attendance for each date in the range
    const start = new Date(`${leave.startDateKey}T00:00:00.000Z`);
    const end = new Date(`${leave.endDateKey}T00:00:00.000Z`);
    const cur = new Date(start);
    while (cur <= end) {
      const dk = cur.toISOString().slice(0, 10);
      await Attendance.findOneAndUpdate(
        { organization: req.orgId, user: leave.user, dateKey: dk },
        { $set: { status: 'On Leave', notes: `${leave.leaveType} leave (approved)` } },
        { upsert: true }
      );
      cur.setUTCDate(cur.getUTCDate() + 1);
    }

    // Deduct balance if enabled
    if (req.orgSettings?.enableLeaveBalances && leave.leaveType !== 'Unpaid') {
      await User.findByIdAndUpdate(leave.user, {
        $inc: { [`leaveBalances.${leave.leaveType}`]: -leave.totalDays },
      });
    }
  }

  leave.status = decision;
  leave.adminResponse = adminResponse;
  leave.reviewedBy = req.user._id;
  leave.reviewedAt = new Date();
  await leave.save();

  await createNotification({
    organization: req.orgId,
    recipient: leave.user,
    type: 'leave_status',
    title: `Leave Request ${decision}`,
    message: `Your ${leave.leaveType} leave (${leave.startDateKey} to ${leave.endDateKey}) was ${decision.toLowerCase()}.${adminResponse ? ` Note: ${adminResponse}` : ''}`,
    relatedEntityType: 'leave',
    relatedEntityId: leave._id,
    actionUrl: '/leave',
  });

  await logAudit({
    organization: req.orgId,
    actor: req.user,
    action: `LEAVE_${decision.toUpperCase()}`,
    entityType: 'LeaveRequest',
    entityId: leave._id,
    description: `${decision} ${leave.leaveType} leave (${leave.totalDays}d) for user ${leave.user}.`,
    req,
  });

  return sendSuccess(res, leave, `Leave request ${decision.toLowerCase()}.`);
});

const cancelLeaveRequest = asyncHandler(async (req, res) => {
  const leave = await LeaveRequest.findOne({ _id: req.params.id, organization: req.orgId });
  if (!leave) throw new AppError('Leave request not found.', 404);
  if (String(leave.user) !== String(req.user._id) && req.user.role !== ROLES.ADMIN) {
    throw new AppError('Not authorized to cancel this leave request.', 403);
  }
  if (leave.status !== 'Pending') {
    throw new AppError('Only pending leave requests can be cancelled.', 400);
  }
  leave.status = 'Cancelled';
  await leave.save();
  return sendSuccess(res, leave, 'Leave request cancelled.');
});

module.exports = { listLeaveRequests, getLeaveById, createLeaveRequest, reviewLeaveRequest, cancelLeaveRequest };

