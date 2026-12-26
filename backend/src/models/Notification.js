const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema(
  {
    organization: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    recipient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    type: {
      type: String,
      enum: [
        'project_assigned',
        'task_assigned',
        'task_deadline',
        'task_overdue',
        'task_review',
        'missing_daily_update',
        'leave_status',
        'payment_update',
        'document_added',
        'report_generated',
        'account_status',
        'attendance_correction',
        'general',
      ],
      default: 'general',
    },
    title: { type: String, required: true, trim: true },
    message: { type: String, required: true, trim: true },
    relatedEntityType: { type: String, default: '' }, // project, task, leave, payment, document, report, etc.
    relatedEntityId: { type: mongoose.Schema.Types.ObjectId, default: null },
    actionUrl: { type: String, default: '' },
    isRead: { type: Boolean, default: false, index: true },
    readAt: { type: Date, default: null },
  },
  { timestamps: true }
);

notificationSchema.index({ organization: 1, recipient: 1, isRead: 1, createdAt: -1 });

module.exports = mongoose.model('Notification', notificationSchema);

