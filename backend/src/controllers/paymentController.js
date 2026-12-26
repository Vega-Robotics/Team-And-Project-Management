const Payment = require('../models/Payment');
const Project = require('../models/Project');
const { AppError, asyncHandler } = require('../middleware/errorHandler');
const { canUserAccessPayments } = require('../middleware/authorize');
const { sendSuccess } = require('../utils/apiResponse');
const { parsePagination, buildMeta } = require('../utils/pagination');
const { generateCode } = require('../utils/crypto');
const { createNotification } = require('../services/notificationService');
const { logAudit } = require('../services/auditService');

const listPayments = asyncHandler(async (req, res) => {
  const { user, project, status, paymentType, paymentPeriod } = req.query;
  const { page, limit, skip } = parsePagination(req.query, { page: 1, limit: 30, maxLimit: 100 });

  const filter = { organization: req.orgId };
  const hasFinanceAccess = canUserAccessPayments(req.user);

  // Members see ONLY their own visible payment records
  if (!hasFinanceAccess) {
    filter.user = req.user._id;
    filter.isVisibleToMember = true;
  } else {
    if (user) filter.user = user;
    if (project) filter.project = project;
  }
  if (status) filter.status = status;
  if (paymentType) filter.paymentType = paymentType;
  if (paymentPeriod) filter.paymentPeriod = paymentPeriod;

  const [payments, total] = await Promise.all([
    Payment.find(filter)
      .populate('user', 'fullName employeeId department designation email')
      .populate('project', 'name projectCode budget')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Payment.countDocuments(filter),
  ]);

  const allScoped = await Payment.find(filter).select('netPayableAmount amountPaid outstandingAmount status project paymentPeriod').lean();
  const summary = {
    totalPayable: Math.round(allScoped.reduce((s, p) => s + (p.netPayableAmount || 0), 0) * 100) / 100,
    totalPaid: Math.round(allScoped.reduce((s, p) => s + (p.amountPaid || 0), 0) * 100) / 100,
    totalOutstanding: Math.round(allScoped.reduce((s, p) => s + (p.outstandingAmount || 0), 0) * 100) / 100,
    pendingCount: allScoped.filter((p) => p.status === 'Pending' || p.status === 'Partially Paid').length,
    overdueCount: allScoped.filter((p) => p.status === 'Overdue').length,
    paidCount: allScoped.filter((p) => p.status === 'Paid').length,
  };

  let projectExpenditure = [];
  if (hasFinanceAccess) {
    const projects = await Project.find({ organization: req.orgId, isArchived: false }).select('name projectCode budget currency').lean();
    projectExpenditure = projects.map((proj) => {
      const pPays = allScoped.filter((p) => String(p.project) === String(proj._id));
      const paid = pPays.reduce((s, p) => s + (p.amountPaid || 0), 0);
      const committed = pPays.reduce((s, p) => s + (p.netPayableAmount || 0), 0);
      return {
        projectId: proj._id,
        projectCode: proj.projectCode,
        name: proj.name,
        budget: proj.budget || 0,
        actualPaid: Math.round(paid * 100) / 100,
        committed: Math.round(committed * 100) / 100,
        variance: Math.round(((proj.budget || 0) - paid) * 100) / 100,
      };
    });
  }

  return sendSuccess(res, { payments, summary, projectExpenditure }, 'Payments fetched.', 200, buildMeta(total, page, limit));
});

const createPayment = asyncHandler(async (req, res) => {
  if (!canUserAccessPayments(req.user)) {
    throw new AppError('You are not authorized to manage payments.', 403);
  }

  const payment = await Payment.create({
    organization: req.orgId,
    paymentCode: generateCode('PAY', 6),
    user: req.body.user,
    project: req.body.project || null,
    paymentType: req.body.paymentType,
    agreedAmountOrRate: Number(req.body.agreedAmountOrRate) || 0,
    currency: req.body.currency || 'INR',
    paymentPeriod: req.body.paymentPeriod,
    baseAmount: Number(req.body.baseAmount) || 0,
    bonus: Number(req.body.bonus) || 0,
    reimbursement: Number(req.body.reimbursement) || 0,
    deductions: Number(req.body.deductions) || 0,
    amountPaid: Number(req.body.amountPaid) || 0,
    dueDate: req.body.dueDate || null,
    paymentDate: req.body.paymentDate || null,
    paymentMethod: req.body.paymentMethod || 'Bank Transfer',
    transactionReference: req.body.transactionReference || '',
    isVisibleToMember: req.body.isVisibleToMember !== false,
    adminNotes: req.body.adminNotes || '',
    createdBy: req.user._id,
  });

  await createNotification({
    organization: req.orgId,
    recipient: payment.user,
    type: 'payment_update',
    title: 'Payment Record Created',
    message: `A ${payment.paymentType} payment record (${payment.paymentCode}) for ${payment.paymentPeriod} has been added (${payment.currency} ${payment.netPayableAmount.toLocaleString('en-IN')}).`,
    relatedEntityType: 'payment',
    relatedEntityId: payment._id,
    actionUrl: '/payments',
  });

  await logAudit({
    organization: req.orgId,
    actor: req.user,
    action: 'PAYMENT_CREATED',
    entityType: 'Payment',
    entityId: payment._id,
    description: `Created payment ${payment.paymentCode} (${payment.currency} ${payment.netPayableAmount}).`,
    req,
  });

  return sendSuccess(res, payment, 'Payment record created.', 201);
});

const updatePayment = asyncHandler(async (req, res) => {
  if (!canUserAccessPayments(req.user)) {
    throw new AppError('You are not authorized to edit payments.', 403);
  }
  const payment = await Payment.findOne({ _id: req.params.id, organization: req.orgId });
  if (!payment) throw new AppError('Payment record not found.', 404);

  const fields = [
    'project',
    'paymentType',
    'agreedAmountOrRate',
    'currency',
    'paymentPeriod',
    'baseAmount',
    'bonus',
    'reimbursement',
    'deductions',
    'amountPaid',
    'dueDate',
    'paymentDate',
    'paymentMethod',
    'transactionReference',
    'status',
    'isVisibleToMember',
    'adminNotes',
  ];
  for (const f of fields) {
    if (req.body[f] !== undefined) payment[f] = req.body[f] === '' ? null : req.body[f];
  }
  await payment.save();

  await logAudit({
    organization: req.orgId,
    actor: req.user,
    action: 'PAYMENT_UPDATED',
    entityType: 'Payment',
    entityId: payment._id,
    description: `Updated payment ${payment.paymentCode} (status: ${payment.status}).`,
    req,
  });

  return sendSuccess(res, payment, 'Payment updated.');
});

const recordPartialPayment = asyncHandler(async (req, res) => {
  if (!canUserAccessPayments(req.user)) {
    throw new AppError('You are not authorized to record payments.', 403);
  }
  const { amount, paymentMethod = 'Bank Transfer', transactionReference = '', note = '' } = req.body;
  const amt = Number(amount);
  if (!amt || amt <= 0) throw new AppError('Payment amount must be greater than zero.', 400);

  const payment = await Payment.findOne({ _id: req.params.id, organization: req.orgId });
  if (!payment) throw new AppError('Payment record not found.', 404);

  payment.partialPayments.push({
    amount: amt,
    paidAt: new Date(),
    paymentMethod,
    transactionReference,
    note,
    recordedBy: req.user._id,
  });
  payment.paymentMethod = paymentMethod;
  if (transactionReference) payment.transactionReference = transactionReference;
  await payment.save();

  await createNotification({
    organization: req.orgId,
    recipient: payment.user,
    type: 'payment_update',
    title: 'Payment Recorded',
    message: `${payment.currency} ${amt.toLocaleString('en-IN')} recorded against ${payment.paymentCode}. Status: ${payment.status}.`,
    relatedEntityType: 'payment',
    relatedEntityId: payment._id,
    actionUrl: '/payments',
  });

  await logAudit({
    organization: req.orgId,
    actor: req.user,
    action: 'PAYMENT_PARTIAL_RECORDED',
    entityType: 'Payment',
    entityId: payment._id,
    description: `Recorded ${payment.currency} ${amt} for ${payment.paymentCode}.`,
    req,
  });

  return sendSuccess(res, payment, 'Payment recorded.');
});

const exportPaymentsCSV = asyncHandler(async (req, res) => {
  if (!canUserAccessPayments(req.user)) {
    throw new AppError('Not authorized to export financial data.', 403);
  }
  const rows = await Payment.find({ organization: req.orgId })
    .populate('user', 'fullName employeeId department')
    .populate('project', 'name projectCode')
    .sort({ createdAt: -1 })
    .lean();

  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = ['Code,Employee ID,Name,Project,Type,Period,Currency,Base,Bonus,Reimbursement,Deductions,Net Payable,Paid,Outstanding,Status,Reference'];
  for (const p of rows) {
    lines.push(
      [
        p.paymentCode,
        p.user?.employeeId,
        p.user?.fullName,
        p.project?.name || '',
        p.paymentType,
        p.paymentPeriod,
        p.currency,
        p.baseAmount,
        p.bonus,
        p.reimbursement,
        p.deductions,
        p.netPayableAmount,
        p.amountPaid,
        p.outstandingAmount,
        p.status,
        p.transactionReference,
      ]
        .map(esc)
        .join(',')
    );
  }
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="payments-report.csv"');
  return res.send(lines.join('\n'));
});

module.exports = { listPayments, createPayment, updatePayment, recordPartialPayment, exportPaymentsCSV };

