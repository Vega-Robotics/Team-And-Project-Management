const Attendance = require('../models/Attendance');
const { ROLES } = require('../constants/roles');
const { AppError, asyncHandler } = require('../middleware/errorHandler');
const { sendSuccess } = require('../utils/apiResponse');
const { parsePagination, buildMeta } = require('../utils/pagination');
const { getDateKey, hoursBetween } = require('../utils/dateUtils');
const { logAudit } = require('../services/auditService');
const { createNotification } = require('../services/notificationService');

const getMyStatus = asyncHandler(async (req, res) => {
  const todayKey = getDateKey(new Date(), req.orgTimezone);
  // Also check if there is an active overnight session from yesterday without checkout
  let record = await Attendance.findOne({ organization: req.orgId, user: req.user._id, dateKey: todayKey })
    .populate('project', 'name projectCode')
    .lean();

  if (!record) {
    const openPrev = await Attendance.findOne({
      organization: req.orgId,
      user: req.user._id,
      checkInTime: { $ne: null },
      checkOutTime: null,
    })
      .sort({ dateKey: -1 })
      .populate('project', 'name projectCode')
      .lean();
    if (openPrev) record = openPrev;
  }

  return sendSuccess(res, { todayKey, timezone: req.orgTimezone, attendance: record });
});

const checkIn = asyncHandler(async (req, res) => {
  const { workMode = 'Office', project = null, notes = '' } = req.body;
  const now = new Date();
  const todayKey = getDateKey(now, req.orgTimezone);

  // Prevent duplicate active check-in
  const openSession = await Attendance.findOne({
    organization: req.orgId,
    user: req.user._id,
    checkInTime: { $ne: null },
    checkOutTime: null,
  });
  if (openSession) {
    throw new AppError(`You already have an active check-in session (${openSession.dateKey}). Please check out first.`, 400);
  }

  const existing = await Attendance.findOne({ organization: req.orgId, user: req.user._id, dateKey: todayKey });
  if (existing && existing.checkInTime) {
    throw new AppError('You have already checked in today.', 400);
  }

  const record = existing
    ? Object.assign(existing, { checkInTime: now, workMode, project: project || null, notes, status: 'Present' })
    : new Attendance({
        organization: req.orgId,
        user: req.user._id,
        dateKey: todayKey,
        checkInTime: now,
        workMode,
        project: project || null,
        notes,
        status: 'Present',
      });

  await record.save();
  return sendSuccess(res, record, 'Checked in successfully.', 201);
});

const startBreak = asyncHandler(async (req, res) => {
  const record = await Attendance.findOne({
    organization: req.orgId,
    user: req.user._id,
    checkInTime: { $ne: null },
    checkOutTime: null,
  }).sort({ dateKey: -1 });

  if (!record) throw new AppError('No active check-in session found.', 400);
  if (record.breakStartedAt) throw new AppError('Break is already in progress.', 400);

  record.breakStartedAt = new Date();
  await record.save();
  return sendSuccess(res, record, 'Break started.');
});

const endBreak = asyncHandler(async (req, res) => {
  const record = await Attendance.findOne({
    organization: req.orgId,
    user: req.user._id,
    checkInTime: { $ne: null },
    checkOutTime: null,
  }).sort({ dateKey: -1 });

  if (!record) throw new AppError('No active check-in session found.', 400);
  if (!record.breakStartedAt) throw new AppError('No active break to end.', 400);

  const minutes = Math.max(0, Math.round((Date.now() - new Date(record.breakStartedAt).getTime()) / 60000));
  record.breakDurationMinutes = (record.breakDurationMinutes || 0) + minutes;
  record.breakStartedAt = null;
  await record.save();
  return sendSuccess(res, record, `Break ended (+${minutes} min).`);
});

const checkOut = asyncHandler(async (req, res) => {
  const { notes = '' } = req.body;
  const record = await Attendance.findOne({
    organization: req.orgId,
    user: req.user._id,
    checkInTime: { $ne: null },
    checkOutTime: null,
  }).sort({ dateKey: -1 });

  if (!record) throw new AppError('No active check-in session found.', 400);

  const now = new Date();
  // Auto-end open break
  if (record.breakStartedAt) {
    const minutes = Math.max(0, Math.round((now.getTime() - new Date(record.breakStartedAt).getTime()) / 60000));
    record.breakDurationMinutes = (record.breakDurationMinutes || 0) + minutes;
    record.breakStartedAt = null;
  }

  const totalHours = hoursBetween(record.checkInTime, now, record.breakDurationMinutes);
  if (totalHours < 0) throw new AppError('Invalid working duration calculated.', 400);

  record.checkOutTime = now;
  record.totalWorkingHours = totalHours;
  record.isIncompleteSession = false;
  if (notes) record.notes = record.notes ? `${record.notes} | ${notes}` : notes;
  const stdHours = req.orgSettings?.standardHoursPerDay || 8;
  if (totalHours > 0 && totalHours < stdHours * 0.5) {
    record.status = 'Half Day';
  }
  await record.save();
  return sendSuccess(res, record, `Checked out successfully. Total: ${totalHours} hrs.`);
});

const listAttendance = asyncHandler(async (req, res) => {
  const { user, startDate, endDate, status, workMode, correctionStatus } = req.query;
  const { page, limit, skip } = parsePagination(req.query, { page: 1, limit: 60, maxLimit: 300 });

  const filter = { organization: req.orgId };
  if (req.user.role === ROLES.MEMBER) {
    filter.user = req.user._id;
  } else if (user) {
    filter.user = user;
  }

  if (startDate || endDate) {
    filter.dateKey = {};
    if (startDate) filter.dateKey.$gte = startDate;
    if (endDate) filter.dateKey.$lte = endDate;
  }
  if (status) filter.status = status;
  if (workMode) filter.workMode = workMode;
  if (correctionStatus) filter['correctionRequest.status'] = correctionStatus;

  const [records, total] = await Promise.all([
    Attendance.find(filter)
      .populate('user', 'fullName employeeId department designation profilePhoto')
      .populate('project', 'name projectCode')
      .sort({ dateKey: -1, createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Attendance.countDocuments(filter),
  ]);

  return sendSuccess(res, records, 'Attendance records fetched.', 200, buildMeta(total, page, limit));
});

const requestCorrection = asyncHandler(async (req, res) => {
  const { requestedCheckIn, requestedCheckOut, requestedBreakMinutes = 0, reason } = req.body;
  if (!reason || !reason.trim()) throw new AppError('A reason is required for correction requests.', 400);

  const record = await Attendance.findOne({ _id: req.params.id, organization: req.orgId });
  if (!record) throw new AppError('Attendance record not found.', 404);
  if (String(record.user) !== String(req.user._id) && req.user.role !== ROLES.ADMIN) {
    throw new AppError('You can only request corrections for your own attendance.', 403);
  }
  if (requestedCheckIn && requestedCheckOut && new Date(requestedCheckOut) <= new Date(requestedCheckIn)) {
    throw new AppError('Check-out time must be after check-in time.', 400);
  }

  record.correctionRequest = {
    status: 'Pending',
    requestedCheckIn: requestedCheckIn ? new Date(requestedCheckIn) : record.checkInTime,
    requestedCheckOut: requestedCheckOut ? new Date(requestedCheckOut) : record.checkOutTime,
    requestedBreakMinutes: Number(requestedBreakMinutes) || 0,
    reason: reason.trim(),
    requestedAt: new Date(),
  };
  record.status = 'Pending Correction';
  await record.save();

  return sendSuccess(res, record, 'Correction request submitted.');
});

const adminCorrectAttendance = asyncHandler(async (req, res) => {
  const { checkInTime, checkOutTime, breakDurationMinutes, status, reason, approveRequest } = req.body;
  if (!reason || !reason.trim()) throw new AppError('Correction reason is required.', 400);

  const record = await Attendance.findOne({ _id: req.params.id, organization: req.orgId });
  if (!record) throw new AppError('Attendance record not found.', 404);

  record.correctionHistory.push({
    actor: req.user._id,
    reason: reason.trim(),
    previousCheckIn: record.checkInTime,
    previousCheckOut: record.checkOutTime,
    previousBreakMinutes: record.breakDurationMinutes,
    previousStatus: record.status,
  });

  if (approveRequest === false) {
    record.correctionRequest.status = 'Rejected';
    record.correctionRequest.adminNote = reason.trim();
    record.correctionRequest.reviewedBy = req.user._id;
    record.correctionRequest.reviewedAt = new Date();
    record.status = record.checkInTime ? 'Present' : 'Absent';
  } else {
    if (checkInTime !== undefined) record.checkInTime = checkInTime ? new Date(checkInTime) : null;
    if (checkOutTime !== undefined) record.checkOutTime = checkOutTime ? new Date(checkOutTime) : null;
    if (breakDurationMinutes !== undefined) record.breakDurationMinutes = Math.max(0, Number(breakDurationMinutes) || 0);
    if (record.checkInTime && record.checkOutTime) {
      if (new Date(record.checkOutTime) <= new Date(record.checkInTime)) {
        throw new AppError('Check-out time must be after check-in time.', 400);
      }
      record.totalWorkingHours = hoursBetween(record.checkInTime, record.checkOutTime, record.breakDurationMinutes);
    }
    record.status = status || 'Present';
    if (record.correctionRequest?.status === 'Pending') {
      record.correctionRequest.status = 'Approved';
      record.correctionRequest.adminNote = reason.trim();
      record.correctionRequest.reviewedBy = req.user._id;
      record.correctionRequest.reviewedAt = new Date();
    }
  }

  await record.save();

  await createNotification({
    organization: req.orgId,
    recipient: record.user,
    type: 'attendance_correction',
    title: 'Attendance Updated',
    message: `Your attendance for ${record.dateKey} was updated by admin: ${reason}`,
    relatedEntityType: 'attendance',
    relatedEntityId: record._id,
    actionUrl: '/attendance',
  });

  await logAudit({
    organization: req.orgId,
    actor: req.user,
    action: 'ATTENDANCE_CORRECTED',
    entityType: 'Attendance',
    entityId: record._id,
    description: `Corrected attendance for ${record.dateKey}: ${reason}`,
    req,
  });

  return sendSuccess(res, record, 'Attendance updated with audit trail.');
});

const exportAttendanceCSV = asyncHandler(async (req, res) => {
  const { startDate, endDate, user } = req.query;
  const filter = { organization: req.orgId };
  if (req.user.role === ROLES.MEMBER) filter.user = req.user._id;
  else if (user) filter.user = user;
  if (startDate || endDate) {
    filter.dateKey = {};
    if (startDate) filter.dateKey.$gte = startDate;
    if (endDate) filter.dateKey.$lte = endDate;
  }

  const rows = await Attendance.find(filter)
    .populate('user', 'fullName employeeId department')
    .sort({ dateKey: -1 })
    .lean();

  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = ['Date,Employee ID,Name,Department,Status,Work Mode,Check In (UTC),Check Out (UTC),Break (min),Total Hours,Notes'];
  for (const r of rows) {
    lines.push(
      [
        r.dateKey,
        r.user?.employeeId,
        r.user?.fullName,
        r.user?.department,
        r.status,
        r.workMode,
        r.checkInTime ? new Date(r.checkInTime).toISOString() : '',
        r.checkOutTime ? new Date(r.checkOutTime).toISOString() : '',
        r.breakDurationMinutes,
        r.totalWorkingHours,
        r.notes,
      ]
        .map(esc)
        .join(',')
    );
  }

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="attendance-${startDate || 'all'}.csv"`);
  return res.send(lines.join('\n'));
});

module.exports = {
  getMyStatus,
  checkIn,
  startBreak,
  endBreak,
  checkOut,
  listAttendance,
  requestCorrection,
  adminCorrectAttendance,
  exportAttendanceCSV,
};

