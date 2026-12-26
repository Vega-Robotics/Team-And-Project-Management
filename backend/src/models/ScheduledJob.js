const mongoose = require('mongoose');

const scheduledJobSchema = new mongoose.Schema(
  {
    organization: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    jobName: { type: String, required: true, trim: true }, // daily_report, weekly_report, monthly_report, deadline_reminders, missing_update_reminder
    runKey: { type: String, required: true, trim: true }, // e.g., daily_report:2026-12-25
    status: { type: String, enum: ['running', 'completed', 'failed'], default: 'running' },
    startedAt: { type: Date, default: Date.now },
    completedAt: { type: Date, default: null },
    error: { type: String, default: '' },
    result: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
);

scheduledJobSchema.index({ organization: 1, jobName: 1, runKey: 1 }, { unique: true });

module.exports = mongoose.model('ScheduledJob', scheduledJobSchema);

