const mongoose = require('mongoose');
const { LEAVE_TYPES, LEAVE_STATUSES } = require('../constants/roles');

const leaveRequestSchema = new mongoose.Schema(
  {
    organization: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    leaveType: { type: String, enum: LEAVE_TYPES, required: true },
    startDateKey: { type: String, required: true, index: true },
    endDateKey: { type: String, required: true, index: true },
    durationType: { type: String, enum: ['Full Day', 'Half Day'], default: 'Full Day' },
    totalDays: { type: Number, required: true, min: 0.5 },
    reason: { type: String, required: true, trim: true, maxlength: 2000 },
    attachmentUrl: { type: String, default: '' },
    attachmentName: { type: String, default: '' },
    handoverNotes: { type: String, default: '', maxlength: 2000 },
    pendingTasks: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Task' }],
    status: { type: String, enum: LEAVE_STATUSES, default: 'Pending', index: true },
    adminResponse: { type: String, default: '', maxlength: 1000 },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    reviewedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

leaveRequestSchema.index({ organization: 1, user: 1, startDateKey: 1, endDateKey: 1 });

module.exports = mongoose.model('LeaveRequest', leaveRequestSchema);

