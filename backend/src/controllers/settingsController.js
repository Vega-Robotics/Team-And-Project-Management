const Organization = require('../models/Organization');
const OrganizationSettings = require('../models/OrganizationSettings');
const { asyncHandler } = require('../middleware/errorHandler');
const { sendSuccess } = require('../utils/apiResponse');
const { logAudit } = require('../services/auditService');

const getSettings = asyncHandler(async (req, res) => {
  const [organization, settings] = await Promise.all([
    Organization.findById(req.orgId).lean(),
    OrganizationSettings.findOne({ organization: req.orgId }).lean(),
  ]);
  return sendSuccess(res, { organization, settings }, 'Settings fetched.');
});

const updateSettings = asyncHandler(async (req, res) => {
  const { organization: orgBody, settings: settingsBody } = req.body;

  let organization = await Organization.findById(req.orgId);
  if (orgBody && organization) {
    for (const f of ['name', 'industry', 'website', 'email', 'phone', 'address']) {
      if (orgBody[f] !== undefined) organization[f] = orgBody[f];
    }
    await organization.save();
  }

  let settings = await OrganizationSettings.findOne({ organization: req.orgId });
  if (!settings) {
    settings = new OrganizationSettings({ organization: req.orgId });
  }
  if (settingsBody) {
    const allowed = [
      'timezone',
      'defaultCurrency',
      'workingDays',
      'standardHoursPerDay',
      'standardHoursPerWeek',
      'workStartTime',
      'workEndTime',
      'dailyUpdateReminderTime',
      'enableLeaveBalances',
      'defaultLeaveBalances',
      'requireAdminApprovalForRegistration',
      'allowEmailReports',
      'reportRecipientEmails',
      'departments',
    ];
    for (const f of allowed) {
      if (settingsBody[f] !== undefined) settings[f] = settingsBody[f];
    }
  }
  await settings.save();

  await logAudit({
    organization: req.orgId,
    actor: req.user,
    action: 'SETTINGS_UPDATED',
    entityType: 'OrganizationSettings',
    entityId: settings._id,
    description: 'Updated organization settings.',
    req,
  });

  return sendSuccess(res, { organization, settings }, 'Settings updated successfully.');
});

module.exports = { getSettings, updateSettings };

