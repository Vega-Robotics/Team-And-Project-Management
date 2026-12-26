const mongoose = require('mongoose');
const { ROLES } = require('../constants/roles');

const invitationSchema = new mongoose.Schema(
  {
    organization: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    email: { type: String, default: '', lowercase: true, trim: true },
    intendedRole: { type: String, enum: [ROLES.MANAGER, ROLES.MEMBER], default: ROLES.MEMBER },
    department: { type: String, default: '' },
    designation: { type: String, default: '' },
    permissions: { type: mongoose.Schema.Types.Mixed, default: {} },
    autoApprove: { type: Boolean, default: false },
    maxUses: { type: Number, default: 1, min: 1 },
    usedCount: { type: Number, default: 0 },
    expiresAt: { type: Date, required: true },
    isRevoked: { type: Boolean, default: false },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    usedBy: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  },
  { timestamps: true }
);

invitationSchema.index({ organization: 1, expiresAt: 1 });

module.exports = mongoose.model('Invitation', invitationSchema);

