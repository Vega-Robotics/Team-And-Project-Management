const mongoose = require('mongoose');

const taskHistorySchema = new mongoose.Schema(
  {
    organization: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    task: { type: mongoose.Schema.Types.ObjectId, ref: 'Task', required: true, index: true },
    actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    action: { type: String, required: true },
    field: { type: String, default: '' },
    oldValue: { type: mongoose.Schema.Types.Mixed, default: null },
    newValue: { type: mongoose.Schema.Types.Mixed, default: null },
    note: { type: String, default: '' },
  },
  { timestamps: true }
);

taskHistorySchema.index({ organization: 1, task: 1, createdAt: -1 });

module.exports = mongoose.model('TaskHistory', taskHistorySchema);

