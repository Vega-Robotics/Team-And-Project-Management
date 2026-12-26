const mongoose = require('mongoose');
const { WORK_MODES, ATTENDANCE_STATUSES } = require('../constants/roles');

const correctionHistorySchema = new mongoose.Schema(
  {
    actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    reason: { type: String, required: true },
    previousCheckIn: { type: Date, default: null },
    previousCheckOut: { type: Date, default: null },
    previousBreakMinutes: { type: Number, default: 0 },
    previousStatus: { type: String, default: '' },
    correctedAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const attendanceSchema = new mongoose.Schema(
  {
    organization: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    dateKey: { type: String, required: true, index: true }, // YYYY-MM-DD in org timezone
    checkInTime: { type: Date, default: null },
    checkOutTime: { type: Date, default: null },
    breakStartedAt: { type: Date, default: null },
    breakDurationMinutes: { type: Number, default: 0, min: 0 },
    totalWorkingHours: { type: Number, default: 0, min: 0 },
    workMode: { type: String, enum: WORK_MODES, default: 'Office' },
    status: { type: String, enum: ATTENDANCE_STATUSES, default: 'Present', index: true },
    project: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', default: null },
    notes: { type: String, default: '', maxlength: 1000 },
    isIncompleteSession: { type: Boolean, default: false },
    correctionRequest: {
      status: { type: String, enum: ['None', 'Pending', 'Approved', 'Rejected'], default: 'None' },
      requestedCheckIn: { type: Date, default: null },
      requestedCheckOut: { type: Date, default: null },
      requestedBreakMinutes: { type: Number, default: null },
      reason: { type: String, default: '' },
      requestedAt: { type: Date, default: null },
      adminNote: { type: String, default: '' },
      reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      reviewedAt: { type: Date, default: null },
    },
    correctionHistory: { type: [correctionHistorySchema], default: [] },
  },
  { timestamps: true }
);

attendanceSchema.index({ organization: 1, user: 1, dateKey: 1 }, { unique: true });
attendanceSchema.index({ organization: 1, dateKey: 1, status: 1 });

module.exports = mongoose.model('Attendance', attendanceSchema);

