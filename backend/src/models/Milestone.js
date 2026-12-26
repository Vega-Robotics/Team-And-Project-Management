const mongoose = require('mongoose');

const milestoneSchema = new mongoose.Schema(
  {
    organization: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    project: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 180 },
    description: { type: String, default: '' },
    dueDate: { type: Date, required: true },
    completedAt: { type: Date, default: null },
    weight: { type: Number, default: 1, min: 0.1, max: 100 },
    status: {
      type: String,
      enum: ['Pending', 'In Progress', 'Completed', 'Delayed'],
      default: 'Pending',
    },
    progressPercentage: { type: Number, default: 0, min: 0, max: 100 },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

milestoneSchema.index({ organization: 1, project: 1, dueDate: 1 });

module.exports = mongoose.model('Milestone', milestoneSchema);

