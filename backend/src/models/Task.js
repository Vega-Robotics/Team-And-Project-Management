const mongoose = require('mongoose');
const { TASK_PRIORITIES, TASK_STATUSES, TASK_REVIEW_STATUSES } = require('../constants/roles');

const commentSchema = new mongoose.Schema(
  {
    author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    text: { type: String, required: true, trim: true, maxlength: 2000 },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const attachmentSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    url: { type: String, required: true },
    mimeType: { type: String, default: '' },
    size: { type: Number, default: 0 },
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    uploadedAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const taskSchema = new mongoose.Schema(
  {
    organization: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    taskCode: { type: String, required: true, trim: true },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    description: { type: String, default: '' },
    project: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
    milestone: { type: mongoose.Schema.Types.ObjectId, ref: 'Milestone', default: null },
    assignees: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true }],
    assignedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    startDate: { type: Date, default: Date.now },
    dueDate: { type: Date, required: true, index: true },
    estimatedHours: { type: Number, default: 0, min: 0 },
    actualHours: { type: Number, default: 0, min: 0 },
    priority: { type: String, enum: TASK_PRIORITIES, default: 'Medium', index: true },
    status: { type: String, enum: TASK_STATUSES, default: 'To Do', index: true },
    progressPercentage: { type: Number, default: 0, min: 0, max: 100 },
    tags: { type: [String], default: [] },
    dependencies: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Task' }],
    attachments: { type: [attachmentSchema], default: [] },
    acceptanceCriteria: { type: [String], default: [] },
    comments: { type: [commentSchema], default: [] },
    blockerReason: { type: String, default: '' },
    expectedResolutionDate: { type: Date, default: null },
    completionDate: { type: Date, default: null },
    reviewStatus: { type: String, enum: TASK_REVIEW_STATUSES, default: 'Not Submitted' },
    reviewFeedback: { type: String, default: '' },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    reviewedAt: { type: Date, default: null },
    order: { type: Number, default: 0 },
  },
  { timestamps: true }
);

taskSchema.index({ organization: 1, taskCode: 1 }, { unique: true });
taskSchema.index({ organization: 1, project: 1, status: 1 });
taskSchema.index({ organization: 1, assignees: 1, status: 1 });

module.exports = mongoose.model('Task', taskSchema);

