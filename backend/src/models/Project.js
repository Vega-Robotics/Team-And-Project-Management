const mongoose = require('mongoose');
const { PROJECT_TYPES, PROJECT_PRIORITIES, PROJECT_STATUSES } = require('../constants/roles');

const projectSchema = new mongoose.Schema(
  {
    organization: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    projectCode: { type: String, required: true, trim: true },
    name: { type: String, required: true, trim: true, maxlength: 180 },
    description: { type: String, default: '', trim: true },
    clientName: { type: String, default: '', trim: true },
    projectType: { type: String, enum: PROJECT_TYPES, default: 'Software' },
    department: { type: String, default: 'Engineering - Software', trim: true, index: true },
    projectManager: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    teamMembers: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    startDate: { type: Date, required: true },
    expectedCompletionDate: { type: Date, required: true },
    actualCompletionDate: { type: Date, default: null },
    priority: { type: String, enum: PROJECT_PRIORITIES, default: 'Medium' },
    status: { type: String, enum: PROJECT_STATUSES, default: 'Planning', index: true },
    budget: { type: Number, default: 0, min: 0 },
    currency: { type: String, default: 'INR' },
    estimatedHours: { type: Number, default: 0, min: 0 },
    actualHours: { type: Number, default: 0, min: 0 },
    technologies: { type: [String], default: [] },
    deliverables: { type: [String], default: [] },
    requirements: { type: String, default: '' },
    risksAndDependencies: { type: String, default: '' },
    progressPercentage: { type: Number, default: 0, min: 0, max: 100 },
    progressMode: { type: String, enum: ['tasks', 'weighted_milestones'], default: 'tasks' },
    isArchived: { type: Boolean, default: false, index: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

projectSchema.index({ organization: 1, projectCode: 1 }, { unique: true });
projectSchema.index({ organization: 1, status: 1, isArchived: 1 });

module.exports = mongoose.model('Project', projectSchema);

