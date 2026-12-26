const mongoose = require('mongoose');

const timeLogSchema = new mongoose.Schema(
  {
    organization: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    project: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
    task: { type: mongoose.Schema.Types.ObjectId, ref: 'Task', default: null, index: true },
    dateKey: { type: String, required: true, index: true },
    hours: { type: Number, required: true, min: 0.05, max: 24 },
    startTime: { type: Date, default: null },
    endTime: { type: Date, default: null },
    description: { type: String, default: '', trim: true, maxlength: 1000 },
    billable: { type: Boolean, default: true },
    source: { type: String, enum: ['manual', 'daily_update', 'attendance'], default: 'manual' },
  },
  { timestamps: true }
);

timeLogSchema.index({ organization: 1, user: 1, dateKey: 1 });
timeLogSchema.index({ organization: 1, project: 1, dateKey: 1 });

module.exports = mongoose.model('TimeLog', timeLogSchema);

