const mongoose = require('mongoose');
const { ASSET_CONDITIONS } = require('../constants/roles');

const assetHistorySchema = new mongoose.Schema(
  {
    action: { type: String, enum: ['Assigned', 'Returned', 'Transferred', 'Maintenance', 'Updated'], required: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    project: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', default: null },
    condition: { type: String, enum: ASSET_CONDITIONS, default: 'Good' },
    notes: { type: String, default: '' },
    actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    timestamp: { type: Date, default: Date.now },
  },
  { _id: true }
);

const assetSchema = new mongoose.Schema(
  {
    organization: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    assetId: { type: String, required: true, trim: true },
    name: { type: String, required: true, trim: true },
    category: { type: String, default: 'Laptop', trim: true }, // Laptop, Dev Kit, Sensor, Monitor, Oscilloscope, etc.
    serialNumber: { type: String, default: '', trim: true },
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    project: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', default: null },
    issueDate: { type: Date, default: null },
    returnDate: { type: Date, default: null },
    condition: { type: String, enum: ASSET_CONDITIONS, default: 'Good' },
    status: { type: String, enum: ['Available', 'Assigned', 'In Maintenance', 'Retired'], default: 'Available' },
    purchaseValue: { type: Number, default: 0, min: 0 },
    notes: { type: String, default: '' },
    history: { type: [assetHistorySchema], default: [] },
  },
  { timestamps: true }
);

assetSchema.index({ organization: 1, assetId: 1 }, { unique: true });

module.exports = mongoose.model('Asset', assetSchema);

