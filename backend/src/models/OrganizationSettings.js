const mongoose = require('mongoose');

const organizationSettingsSchema = new mongoose.Schema(
  {
    organization: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', required: true, unique: true },
    timezone: { type: String, default: 'Asia/Kolkata' },
    defaultCurrency: { type: String, default: 'INR' },
    workingDays: { type: [Number], default: [1, 2, 3, 4, 5] }, // 0=Sun..6=Sat
    standardHoursPerDay: { type: Number, default: 8, min: 1, max: 24 },
    standardHoursPerWeek: { type: Number, default: 40, min: 1, max: 168 },
    workStartTime: { type: String, default: '09:30' },
    workEndTime: { type: String, default: '18:30' },
    dailyUpdateReminderTime: { type: String, default: '18:00' },
    dailyReportScheduleCron: { type: String, default: '30 20 * * *' }, // 8:30 PM
    weeklyReportScheduleCron: { type: String, default: '0 21 * * 5' }, // Friday 9 PM
    monthlyReportScheduleCron: { type: String, default: '0 22 28-31 * *' },
    enableLeaveBalances: { type: Boolean, default: true },
    defaultLeaveBalances: {
      Casual: { type: Number, default: 12 },
      Sick: { type: Number, default: 10 },
      Emergency: { type: Number, default: 4 },
      Planned: { type: Number, default: 15 },
      Unpaid: { type: Number, default: 999 },
      Other: { type: Number, default: 5 },
    },
    requireAdminApprovalForRegistration: { type: Boolean, default: true },
    allowEmailReports: { type: Boolean, default: false },
    reportRecipientEmails: { type: [String], default: [] },
    departments: {
      type: [String],
      default: [
        'Engineering - Software',
        'Engineering - Hardware',
        'Embedded & IoT',
        'AI & Data Science',
        'QA & Testing',
        'Design & UX',
        'Project Management',
        'Operations & Finance',
      ],
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('OrganizationSettings', organizationSettingsSchema);

