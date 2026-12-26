const mongoose = require('mongoose');
const { PAYMENT_TYPES, PAYMENT_STATUSES } = require('../constants/roles');

const partialPaymentSchema = new mongoose.Schema(
  {
    amount: { type: Number, required: true, min: 0.01 },
    paidAt: { type: Date, default: Date.now },
    paymentMethod: { type: String, default: 'Bank Transfer' },
    transactionReference: { type: String, default: '' },
    note: { type: String, default: '' },
    recordedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { _id: true }
);

const paymentSchema = new mongoose.Schema(
  {
    organization: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    paymentCode: { type: String, required: true, trim: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    project: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', default: null, index: true },
    paymentType: { type: String, enum: PAYMENT_TYPES, required: true },
    agreedAmountOrRate: { type: Number, default: 0, min: 0 },
    currency: { type: String, default: 'INR' },
    paymentPeriod: { type: String, required: true, trim: true }, // e.g., "2026-12" or "Week 51"
    baseAmount: { type: Number, required: true, min: 0 },
    bonus: { type: Number, default: 0, min: 0 },
    reimbursement: { type: Number, default: 0, min: 0 },
    deductions: { type: Number, default: 0, min: 0 },
    netPayableAmount: { type: Number, required: true, min: 0 },
    amountPaid: { type: Number, default: 0, min: 0 },
    outstandingAmount: { type: Number, default: 0, min: 0 },
    dueDate: { type: Date, default: null },
    paymentDate: { type: Date, default: null },
    paymentMethod: { type: String, default: 'Bank Transfer', trim: true },
    transactionReference: { type: String, default: '', trim: true },
    receiptUrl: { type: String, default: '' },
    receiptName: { type: String, default: '' },
    status: { type: String, enum: PAYMENT_STATUSES, default: 'Pending', index: true },
    isVisibleToMember: { type: Boolean, default: true },
    adminNotes: { type: String, default: '', maxlength: 2000 },
    partialPayments: { type: [partialPaymentSchema], default: [] },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

paymentSchema.index({ organization: 1, paymentCode: 1 }, { unique: true });

paymentSchema.pre('validate', function calculateTotals(next) {
  this.netPayableAmount = Math.max(
    0,
    Math.round(((Number(this.baseAmount) || 0) + (Number(this.bonus) || 0) + (Number(this.reimbursement) || 0) - (Number(this.deductions) || 0)) * 100) / 100
  );
  if (Array.isArray(this.partialPayments) && this.partialPayments.length > 0) {
    this.amountPaid = Math.round(
      this.partialPayments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0) * 100
    ) / 100;
  }
  this.outstandingAmount = Math.max(0, Math.round((this.netPayableAmount - (Number(this.amountPaid) || 0)) * 100) / 100);
  if (this.status !== 'Cancelled') {
    if (this.netPayableAmount > 0 && this.outstandingAmount === 0) {
      this.status = 'Paid';
      if (!this.paymentDate) this.paymentDate = new Date();
    } else if (this.amountPaid > 0 && this.outstandingAmount > 0) {
      this.status = 'Partially Paid';
    } else if (this.dueDate && new Date(this.dueDate) < new Date() && this.outstandingAmount > 0) {
      this.status = 'Overdue';
    } else if (this.amountPaid === 0) {
      this.status = 'Pending';
    }
  }
  next();
});

module.exports = mongoose.model('Payment', paymentSchema);

