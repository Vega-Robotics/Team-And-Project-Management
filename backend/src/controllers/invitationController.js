const Invitation = require('../models/Invitation');
const { AppError, asyncHandler } = require('../middleware/errorHandler');
const { sendSuccess } = require('../utils/apiResponse');
const { generateCode } = require('../utils/crypto');
const { sendEmail } = require('../services/emailService');
const { logAudit } = require('../services/auditService');
const { env } = require('../config/env');

const listInvitations = asyncHandler(async (req, res) => {
  const invitations = await Invitation.find({ organization: req.orgId })
    .populate('createdBy', 'fullName email')
    .sort({ createdAt: -1 })
    .lean();
  return sendSuccess(res, invitations, 'Invitations fetched.');
});

const createInvitation = asyncHandler(async (req, res) => {
  const {
    email = '',
    intendedRole = 'member',
    department = '',
    designation = '',
    permissions = {},
    autoApprove = true,
    maxUses = 1,
    expiresInDays = 7,
  } = req.body;

  const code = generateCode('INV', 8);
  const expiresAt = new Date(Date.now() + Math.max(1, Number(expiresInDays) || 7) * 86400000);

  const invitation = await Invitation.create({
    organization: req.orgId,
    code,
    email: email.toLowerCase().trim(),
    intendedRole: intendedRole === 'manager' ? 'manager' : 'member',
    department,
    designation,
    permissions,
    autoApprove: Boolean(autoApprove),
    maxUses: Math.max(1, Number(maxUses) || 1),
    expiresAt,
    createdBy: req.user._id,
  });

  if (invitation.email) {
    const signupUrl = `${env.CLIENT_URL}/auth?invite=${code}&tab=${invitation.intendedRole === 'manager' ? 'admin' : 'member'}`;
    await sendEmail({
      to: invitation.email,
      subject: `You're invited to join Vega Robotics Pvt Ltd`,
      text: `You have been invited as a ${invitation.intendedRole}. Use code ${code} at ${signupUrl}`,
      html: `<p>You have been invited to join <strong>Vega Robotics Pvt Ltd</strong> as a <strong>${invitation.intendedRole}</strong>.</p><p>Invitation Code: <strong>${code}</strong></p><p><a href="${signupUrl}">Accept Invitation</a></p>`,
    });
  }

  await logAudit({
    organization: req.orgId,
    actor: req.user,
    action: 'INVITATION_CREATED',
    entityType: 'Invitation',
    entityId: invitation._id,
    description: `Created ${invitation.intendedRole} invitation ${code}${invitation.email ? ` for ${invitation.email}` : ''}.`,
    req,
  });

  return sendSuccess(res, invitation, 'Invitation created successfully.', 201);
});

const revokeInvitation = asyncHandler(async (req, res) => {
  const invitation = await Invitation.findOne({ _id: req.params.id, organization: req.orgId });
  if (!invitation) throw new AppError('Invitation not found.', 404);
  invitation.isRevoked = true;
  await invitation.save();
  return sendSuccess(res, invitation, 'Invitation revoked.');
});

module.exports = { listInvitations, createInvitation, revokeInvitation };

