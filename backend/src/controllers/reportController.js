const Report = require('../models/Report');
const ScheduledJob = require('../models/ScheduledJob');
const { ROLES } = require('../constants/roles');
const { AppError, asyncHandler } = require('../middleware/errorHandler');
const { canUserAccessPayments, canUserApproveLeave } = require('../middleware/authorize');
const { sendSuccess } = require('../utils/apiResponse');
const { parsePagination, buildMeta } = require('../utils/pagination');
const { generateReport, reportToCSV, reportToExcelBuffer, reportToPDFBuffer } = require('../services/reportService');
const { sendEmail } = require('../services/emailService');
const { logAudit } = require('../services/auditService');

const listReports = asyncHandler(async (req, res) => {
  const { type } = req.query;
  const { page, limit, skip } = parsePagination(req.query, { page: 1, limit: 20, maxLimit: 100 });
  const filter = { organization: req.orgId };
  if (type) filter.type = type;

  // Hide reports containing financial data from unauthorized users
  if (!canUserAccessPayments(req.user)) {
    filter['filters.includeFinancials'] = { $ne: true };
  }

  const [reports, total] = await Promise.all([
    Report.find(filter)
      .populate('generatedBy', 'fullName role')
      .populate('filters.project', 'name projectCode')
      .populate('filters.member', 'fullName employeeId')
      .sort({ generatedAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Report.countDocuments(filter),
  ]);

  return sendSuccess(res, reports, 'Reports fetched.', 200, buildMeta(total, page, limit));
});

const getReportById = asyncHandler(async (req, res) => {
  const report = await Report.findOne({ _id: req.params.id, organization: req.orgId })
    .populate('generatedBy', 'fullName email')
    .lean();
  if (!report) throw new AppError('Report not found.', 404);
  if (report.filters?.includeFinancials && !canUserAccessPayments(req.user)) {
    throw new AppError('You are not authorized to view financial report data.', 403);
  }
  return sendSuccess(res, report, 'Report fetched.');
});

const createReport = asyncHandler(async (req, res) => {
  const {
    type = 'daily',
    periodStartKey,
    periodEndKey,
    project,
    member,
    department = '',
    status = '',
    includeFinancials = false,
    includeLeaveDetails = false,
    forceNew = false,
    emailTo = '',
  } = req.body;

  const allowFin = Boolean(includeFinancials) && canUserAccessPayments(req.user);
  const allowLeave = Boolean(includeLeaveDetails) && canUserApproveLeave(req.user);

  const { report, duplicate } = await generateReport({
    orgId: req.orgId,
    type,
    periodStartKey,
    periodEndKey,
    filters: {
      project: project || null,
      member: member || null,
      department,
      status,
      includeFinancials: allowFin,
      includeLeaveDetails: allowLeave,
    },
    generatedBy: req.user._id,
    generationSource: 'manual',
    timeZone: req.orgTimezone,
    forceNew: Boolean(forceNew),
  });

  if (emailTo && req.user.role === ROLES.ADMIN) {
    const pdfBuf = await reportToPDFBuffer(report);
    await sendEmail({
      to: emailTo,
      subject: `[Vega Robotics] ${report.title}`,
      text: `Please find attached ${report.title}.`,
      attachments: [{ filename: `${report.reportCode}.pdf`, content: pdfBuf }],
    });
    report.emailedTo.push(...emailTo.split(',').map((e) => e.trim()).filter(Boolean));
    await report.save();
  }

  await logAudit({
    organization: req.orgId,
    actor: req.user,
    action: 'REPORT_GENERATED',
    entityType: 'Report',
    entityId: report._id,
    description: `${duplicate ? 'Retrieved existing' : 'Generated'} ${type} report ${report.reportCode}.`,
    req,
  });

  return sendSuccess(
    res,
    { report, duplicate },
    duplicate ? 'Report already exists for this period and filters. Showing saved snapshot.' : 'Report generated successfully.',
    duplicate ? 200 : 201
  );
});

const exportReport = asyncHandler(async (req, res) => {
  const { format = 'csv' } = req.query;
  const report = await Report.findOne({ _id: req.params.id, organization: req.orgId }).lean();
  if (!report) throw new AppError('Report not found.', 404);
  if (report.filters?.includeFinancials && !canUserAccessPayments(req.user)) {
    throw new AppError('Not authorized to export financial reports.', 403);
  }

  if (format === 'csv') {
    const csv = reportToCSV(report);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${report.reportCode}.csv"`);
    return res.send(csv);
  }

  if (format === 'xlsx' || format === 'excel') {
    const buffer = await reportToExcelBuffer(report);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${report.reportCode}.xlsx"`);
    return res.send(buffer);
  }

  if (format === 'pdf') {
    const buffer = await reportToPDFBuffer(report);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${report.reportCode}.pdf"`);
    return res.send(buffer);
  }

  throw new AppError('Unsupported export format. Use csv, xlsx, or pdf.', 400);
});

const listScheduledJobs = asyncHandler(async (req, res) => {
  const jobs = await ScheduledJob.find({ organization: req.orgId }).sort({ createdAt: -1 }).limit(50).lean();
  return sendSuccess(res, jobs, 'Scheduled job runs fetched.');
});

const deleteReport = asyncHandler(async (req, res) => {
  const report = await Report.findOneAndDelete({ _id: req.params.id, organization: req.orgId });
  if (!report) throw new AppError('Report not found.', 404);
  return sendSuccess(res, null, 'Report deleted.');
});

module.exports = { listReports, getReportById, createReport, exportReport, listScheduledJobs, deleteReport };

