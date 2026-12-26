const mongoose = require('mongoose');

const reportSchema = new mongoose.Schema(
  {
    organization: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    reportCode: { type: String, required: true, trim: true },
    title: { type: String, required: true, trim: true },
    type: { type: String, enum: ['daily', 'weekly', 'monthly', 'custom'], required: true, index: true },
    periodStartKey: { type: String, required: true },
    periodEndKey: { type: String, required: true },
    scopeKey: { type: String, required: true }, // prevents duplicate reports for same period+type+filters
    filters: {
      project: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', default: null },
      member: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      department: { type: String, default: '' },
      status: { type: String, default: '' },
      includeFinancials: { type: Boolean, default: false },
      includeLeaveDetails: { type: Boolean, default: false },
    },
    generatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    generationSource: { type: String, enum: ['manual', 'scheduled'], default: 'manual' },
    generatedAt: { type: Date, default: Date.now },
    summary: { type: mongoose.Schema.Types.Mixed, required: true },
    sections: { type: mongoose.Schema.Types.Mixed, required: true },
    emailedTo: { type: [String], default: [] },
  },
  { timestamps: true }
);

reportSchema.index({ organization: 1, reportCode: 1 }, { unique: true });
reportSchema.index({ organization: 1, scopeKey: 1 }, { unique: true });

module.exports = mongoose.model('Report', reportSchema);

