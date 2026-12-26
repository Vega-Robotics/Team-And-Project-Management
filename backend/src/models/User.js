const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const {
  ROLES,
  ACCOUNT_STATUS,
  EMPLOYMENT_TYPES,
  EXPERIENCE_LEVELS,
  AVAILABILITY_STATUS,
} = require('../constants/roles');

const permissionsSchema = new mongoose.Schema(
  {
    canAccessPayments: { type: Boolean, default: false },
    canApproveLeave: { type: Boolean, default: false },
    canManageProjects: { type: Boolean, default: false },
    canManageTasks: { type: Boolean, default: false },
    canViewOrgReports: { type: Boolean, default: false },
    canManageDocuments: { type: Boolean, default: false },
  },
  { _id: false }
);

const userSchema = new mongoose.Schema(
  {
    organization: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    employeeId: { type: String, required: true, trim: true },
    fullName: { type: String, required: true, trim: true, maxlength: 120 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    passwordHash: { type: String, required: true, select: false },
    phone: { type: String, default: '', trim: true },
    profilePhoto: { type: String, default: '' },
    designation: { type: String, default: 'Team Member', trim: true },
    department: { type: String, default: 'Engineering - Software', trim: true, index: true },
    role: { type: String, enum: Object.values(ROLES), default: ROLES.MEMBER, index: true },
    permissions: { type: permissionsSchema, default: () => ({}) },
    skills: { type: [String], default: [] },
    experienceLevel: { type: String, enum: EXPERIENCE_LEVELS, default: 'Mid' },
    joiningDate: { type: Date, default: Date.now },
    employmentType: { type: String, enum: EMPLOYMENT_TYPES, default: 'Full-time' },
    reportingManager: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    weeklyCapacityHours: { type: Number, default: 40, min: 0, max: 168 },
    availabilityStatus: { type: String, enum: AVAILABILITY_STATUS, default: 'Available' },
    paymentArrangement: {
      paymentType: {
        type: String,
        enum: ['Salary', 'Stipend', 'Hourly', 'Contract', 'Project-based'],
        default: 'Salary',
      },
      rateOrAmount: { type: Number, default: 0, min: 0 },
      currency: { type: String, default: 'INR' },
    },
    leaveBalances: {
      Casual: { type: Number, default: 12 },
      Sick: { type: Number, default: 10 },
      Emergency: { type: Number, default: 4 },
      Planned: { type: Number, default: 15 },
      Unpaid: { type: Number, default: 999 },
      Other: { type: Number, default: 5 },
    },
    accountStatus: {
      type: String,
      enum: Object.values(ACCOUNT_STATUS),
      default: ACCOUNT_STATUS.PENDING,
      index: true,
    },
    emailVerified: { type: Boolean, default: false },
    emailVerificationTokenHash: { type: String, default: null, select: false },
    emailVerificationExpires: { type: Date, default: null, select: false },
    passwordResetTokenHash: { type: String, default: null, select: false },
    passwordResetExpires: { type: Date, default: null, select: false },
    lastLoginAt: { type: Date, default: null },
    tokenVersion: { type: Number, default: 0 },
    bio: { type: String, default: '', maxlength: 500 },
  },
  { timestamps: true }
);

userSchema.index({ organization: 1, employeeId: 1 }, { unique: true });
userSchema.index({ organization: 1, role: 1, accountStatus: 1 });

userSchema.methods.comparePassword = async function comparePassword(candidatePassword) {
  return bcrypt.compare(candidatePassword, this.passwordHash);
};

userSchema.methods.toSafeJSON = function toSafeJSON() {
  const obj = this.toObject();
  delete obj.passwordHash;
  delete obj.emailVerificationTokenHash;
  delete obj.emailVerificationExpires;
  delete obj.passwordResetTokenHash;
  delete obj.passwordResetExpires;
  return obj;
};

module.exports = mongoose.model('User', userSchema);

