const mongoose = require('mongoose');

const resourceAllocationSchema = new mongoose.Schema(
  {
    organization: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    project: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
    weekStartKey: { type: String, required: true, index: true }, // Monday YYYY-MM-DD
    weekEndKey: { type: String, required: true },
    allocatedHours: { type: Number, required: true, min: 0, max: 168 },
    notes: { type: String, default: '' },
    assignedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

resourceAllocationSchema.index(
  { organization: 1, user: 1, project: 1, weekStartKey: 1 },
  { unique: true }
);

module.exports = mongoose.model('ResourceAllocation', resourceAllocationSchema);

