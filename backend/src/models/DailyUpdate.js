const mongoose = require('mongoose');

const taskEntrySchema = new mongoose.Schema(
  {
    task: { type: mongoose.Schema.Types.ObjectId, ref: 'Task', required: true },
    hoursSpent: { type: Number, required: true, min: 0, max: 24 },
    statusUpdate: { type: String, default: '' },
  },
  { _id: false }
);

const dailyUpdateSchema = new mongoose.Schema(
  {
    organization: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    project: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
    dateKey: { type: String, required: true, index: true }, // YYYY-MM-DD
    reportType: { type: String, enum: ['daily', 'weekly'], default: 'daily' },
    tasksWorkedOn: { type: [taskEntrySchema], default: [] },
    workCompletedToday: { type: String, default: '' },
    workInProgress: { type: String, default: '' },
    totalHours: { type: Number, default: 0, min: 0, max: 168 },
    progressPercentage: { type: Number, default: 0, min: 0, max: 100 },
    deliverableLinks: { type: [String], default: [] },
    challengesFaced: { type: String, default: '' },
    blockedTasks: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Task' }],
    reasonForPendingWork: { type: String, default: '' },
    supportRequired: { type: String, default: '' },
    planForTomorrow: { type: String, default: '' },
    status: { type: String, enum: ['Draft', 'Submitted', 'Reviewed', 'Changes Requested'], default: 'Draft' },
    submittedAt: { type: Date, default: null },
    adminComment: { type: String, default: '' },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    reviewedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

dailyUpdateSchema.index({ organization: 1, user: 1, project: 1, dateKey: 1, reportType: 1 }, { unique: true });

module.exports = mongoose.model('DailyUpdate', dailyUpdateSchema);

