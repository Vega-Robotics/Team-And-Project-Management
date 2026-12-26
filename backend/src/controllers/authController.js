const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const Organization = require('../models/Organization');
const OrganizationSettings = require('../models/OrganizationSettings');
const User = require('../models/User');
const Invitation = require('../models/Invitation');
const { env } = require('../config/env');
const { ROLES, ACCOUNT_STATUS } = require('../constants/roles');
const { AppError, asyncHandler } = require('../middleware/errorHandler');
const { sendSuccess } = require('../utils/apiResponse');
const { generateRandomToken, hashToken, generateCode } = require('../utils/crypto');
const { sendEmail } = require('../services/emailService');
const { logAudit } = require('../services/auditService');
const { notifyMany } = require('../services/notificationService');

function signToken(user) {
  return jwt.sign(
    {
      sub: String(user._id),
      org: String(user.organization._id || user.organization),
      role: user.role,
      tv: user.tokenVersion || 0,
    },
    env.JWT_SECRET,
    { expiresIn: env.JWT_EXPIRES_IN }
  );
}

function setAuthCookies(res, token) {
  const isProd = env.NODE_ENV === 'production';
  const csrfToken = generateRandomToken(24);
  res.cookie(env.COOKIE_NAME, token, {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/',
  });
  res.cookie(env.CSRF_COOKIE_NAME, csrfToken, {
    httpOnly: false,
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/',
  });
  return csrfToken;
}

function clearAuthCookies(res) {
  res.clearCookie(env.COOKIE_NAME, { path: '/' });
  res.clearCookie(env.CSRF_COOKIE_NAME, { path: '/' });
}

const register = asyncHandler(async (req, res) => {
  const {
    fullName,
    email,
    password,
    phone = '',
    profilePhoto = '',
    designation = 'Team Member',
    department = 'Engineering - Software',
    invitationCode,
    portalTab = 'member',
  } = req.body;

  const normalizedEmail = String(email).toLowerCase().trim();
  const existing = await User.findOne({ email: normalizedEmail });
  if (existing) {
    throw new AppError('An account with this email address already exists.', 409);
  }

  if (!invitationCode || !String(invitationCode).trim()) {
    throw new AppError('A valid organization or invitation code is required to register.', 400);
  }

  const codeUpper = String(invitationCode).trim().toUpperCase();
  let org = null;
  let assignedRole = ROLES.MEMBER;
  let assignedPermissions = {};
  let accountStatus = ACCOUNT_STATUS.PENDING;
  let usedInvitation = null;

  // Check Invitation first
  const invitation = await Invitation.findOne({ code: codeUpper });
  if (invitation) {
    if (invitation.isRevoked) throw new AppError('This invitation code has been revoked.', 400);
    if (invitation.expiresAt < new Date()) throw new AppError('This invitation code has expired.', 400);
    if (invitation.usedCount >= invitation.maxUses) throw new AppError('This invitation code has reached its usage limit.', 400);
    if (invitation.email && invitation.email !== normalizedEmail) {
      throw new AppError('This invitation code is restricted to a different email address.', 400);
    }
    // Public users can never assign themselves admin privileges via registration
    assignedRole = invitation.intendedRole === ROLES.MANAGER ? ROLES.MANAGER : ROLES.MEMBER;
    assignedPermissions = invitation.permissions || {};
    org = await Organization.findById(invitation.organization);
    accountStatus = invitation.autoApprove ? ACCOUNT_STATUS.ACTIVE : ACCOUNT_STATUS.PENDING;
    usedInvitation = invitation;
  } else {
    // Fallback to organization code (always creates Pending member account — never admin)
    org = await Organization.findOne({ code: codeUpper, isActive: true });
    if (!org) {
      throw new AppError('Invalid organization or invitation code.', 400);
    }
    if (portalTab === 'admin') {
      throw new AppError(
        'Admin accounts cannot be self-registered. Use a manager invitation code or run the secure initial admin setup.',
        403
      );
    }
    assignedRole = ROLES.MEMBER;
    const settings = await OrganizationSettings.findOne({ organization: org._id }).lean();
    accountStatus = settings?.requireAdminApprovalForRegistration === false ? ACCOUNT_STATUS.ACTIVE : ACCOUNT_STATUS.PENDING;
  }

  if (!org) {
    throw new AppError('Organization not found or inactive.', 400);
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const rawVerifyToken = generateRandomToken(32);
  const settings = await OrganizationSettings.findOne({ organization: org._id }).lean();

  const user = await User.create({
    organization: org._id,
    employeeId: generateCode('EMP', 5),
    fullName: fullName.trim(),
    email: normalizedEmail,
    passwordHash,
    phone: phone.trim(),
    profilePhoto,
    designation: usedInvitation?.designation || designation.trim(),
    department: usedInvitation?.department || department.trim(),
    role: assignedRole,
    permissions: assignedPermissions,
    accountStatus,
    emailVerified: false,
    emailVerificationTokenHash: hashToken(rawVerifyToken),
    emailVerificationExpires: new Date(Date.now() + 24 * 60 * 60 * 1000),
    leaveBalances: settings?.defaultLeaveBalances || undefined,
  });

  if (usedInvitation) {
    usedInvitation.usedCount += 1;
    usedInvitation.usedBy.push(user._id);
    await usedInvitation.save();
  }

  const verifyUrl = `${env.CLIENT_URL}/verify-email?token=${rawVerifyToken}&email=${encodeURIComponent(normalizedEmail)}`;
  await sendEmail({
    to: normalizedEmail,
    subject: `Verify your ${org.name} account`,
    text: `Welcome to ${org.name}! Please verify your email by visiting: ${verifyUrl}`,
    html: `<p>Welcome to <strong>${org.name}</strong>!</p><p>Please verify your email address:</p><p><a href="${verifyUrl}">${verifyUrl}</a></p>`,
  });

  // Notify admins of pending approval
  if (accountStatus === ACCOUNT_STATUS.PENDING) {
    const admins = await User.find({ organization: org._id, role: ROLES.ADMIN, accountStatus: ACCOUNT_STATUS.ACTIVE }).select('_id').lean();
    await notifyMany(
      admins.map((a) => a._id),
      {
        organization: org._id,
        type: 'account_status',
        title: 'New Member Registration Pending',
        message: `${user.fullName} (${user.email}) registered and awaits approval.`,
        relatedEntityType: 'user',
        relatedEntityId: user._id,
        actionUrl: '/members',
      }
    );
  }

  await logAudit({
    organization: org._id,
    actor: user,
    action: 'USER_REGISTERED',
    entityType: 'User',
    entityId: user._id,
    description: `${user.fullName} registered with role ${user.role} (status: ${accountStatus}).`,
    req,
  });

  const devVerifyToken = env.NODE_ENV !== 'production' ? rawVerifyToken : undefined;
  return sendSuccess(
    res,
    {
      user: user.toSafeJSON(),
      requiresApproval: accountStatus === ACCOUNT_STATUS.PENDING,
      verificationTokenPreview: devVerifyToken,
    },
    accountStatus === ACCOUNT_STATUS.PENDING
      ? 'Registration submitted! Please verify your email. An administrator must approve your account before login.'
      : 'Registration successful! Please verify your email and log in.',
    201
  );
});

const login = asyncHandler(async (req, res) => {
  const { email, password, portalTab } = req.body;
  const normalizedEmail = String(email).toLowerCase().trim();

  const user = await User.findOne({ email: normalizedEmail })
    .select('+passwordHash')
    .populate('organization', 'name code isActive logoUrl');

  if (!user) {
    throw new AppError('Invalid email or password.', 401);
  }

  const isMatch = await user.comparePassword(password);
  if (!isMatch) {
    throw new AppError('Invalid email or password.', 401);
  }

  if (portalTab === 'admin' && user.role === ROLES.MEMBER) {
    throw new AppError('This portal is for Admins and Project Managers. Please use the Team Member tab.', 403);
  }
  if (portalTab === 'member' && (user.role === ROLES.ADMIN || user.role === ROLES.MANAGER)) {
    throw new AppError('Admin and Manager accounts must sign in using the Admin / Manager tab.', 403);
  }

  if (user.accountStatus === ACCOUNT_STATUS.PENDING) {
    throw new AppError('Your account is pending administrator approval.', 403);
  }
  if (user.accountStatus === ACCOUNT_STATUS.SUSPENDED) {
    throw new AppError('Your account has been suspended. Please contact your administrator.', 403);
  }
  if (user.accountStatus === ACCOUNT_STATUS.DEACTIVATED) {
    throw new AppError('Your account has been deactivated.', 403);
  }
  if (!user.organization?.isActive) {
    throw new AppError('Your organization is currently inactive.', 403);
  }

  user.lastLoginAt = new Date();
  await user.save();

  const token = signToken(user);
  const csrfToken = setAuthCookies(res, token);

  await logAudit({
    organization: user.organization._id,
    actor: user,
    action: 'USER_LOGIN',
    entityType: 'User',
    entityId: user._id,
    description: `${user.fullName} logged in.`,
    req,
  });

  const safeUser = user.toSafeJSON();
  return sendSuccess(res, { user: safeUser, csrfToken }, 'Logged in successfully.');
});

const logout = asyncHandler(async (req, res) => {
  clearAuthCookies(res);
  return sendSuccess(res, null, 'Logged out successfully.');
});

const getMe = asyncHandler(async (req, res) => {
  const settings = await OrganizationSettings.findOne({ organization: req.orgId }).lean();
  const safeUser = req.user.toSafeJSON ? req.user.toSafeJSON() : req.user;
  return sendSuccess(res, { user: safeUser, settings }, 'Profile fetched.');
});

const verifyEmail = asyncHandler(async (req, res) => {
  const { email, token } = req.body;
  if (!email || !token) throw new AppError('Email and verification token are required.', 400);

  const user = await User.findOne({ email: String(email).toLowerCase().trim() }).select(
    '+emailVerificationTokenHash +emailVerificationExpires'
  );
  if (!user) throw new AppError('Account not found.', 404);
  if (user.emailVerified) return sendSuccess(res, null, 'Email is already verified.');

  if (
    !user.emailVerificationTokenHash ||
    user.emailVerificationTokenHash !== hashToken(token) ||
    !user.emailVerificationExpires ||
    user.emailVerificationExpires < new Date()
  ) {
    throw new AppError('Invalid or expired verification token.', 400);
  }

  user.emailVerified = true;
  user.emailVerificationTokenHash = null;
  user.emailVerificationExpires = null;
  await user.save();

  return sendSuccess(res, null, 'Email verified successfully.');
});

const forgotPassword = asyncHandler(async (req, res) => {
  const { email } = req.body;
  const normalizedEmail = String(email || '').toLowerCase().trim();
  const user = await User.findOne({ email: normalizedEmail });

  let previewToken;
  if (user) {
    const rawToken = generateRandomToken(32);
    user.passwordResetTokenHash = hashToken(rawToken);
    user.passwordResetExpires = new Date(Date.now() + 60 * 60 * 1000); // 1 hour
    await user.save();

    const resetUrl = `${env.CLIENT_URL}/reset-password?token=${rawToken}&email=${encodeURIComponent(normalizedEmail)}`;
    await sendEmail({
      to: normalizedEmail,
      subject: 'Reset your Vega Robotics password',
      text: `Click the link to reset your password (valid for 1 hour): ${resetUrl}`,
      html: `<p>You requested a password reset.</p><p><a href="${resetUrl}">Reset Password</a></p><p>This link expires in 1 hour.</p>`,
    });
    if (env.NODE_ENV !== 'production') previewToken = rawToken;
  }

  return sendSuccess(
    res,
    previewToken ? { resetTokenPreview: previewToken } : null,
    'If an account exists for that email, a password reset link has been sent.'
  );
});

const resetPassword = asyncHandler(async (req, res) => {
  const { email, token, password } = req.body;
  const user = await User.findOne({ email: String(email).toLowerCase().trim() }).select(
    '+passwordResetTokenHash +passwordResetExpires +passwordHash'
  );
  if (!user) throw new AppError('Invalid reset request.', 400);

  if (
    !user.passwordResetTokenHash ||
    user.passwordResetTokenHash !== hashToken(token) ||
    !user.passwordResetExpires ||
    user.passwordResetExpires < new Date()
  ) {
    throw new AppError('Invalid or expired password reset token.', 400);
  }

  user.passwordHash = await bcrypt.hash(password, 12);
  user.passwordResetTokenHash = null;
  user.passwordResetExpires = null;
  user.tokenVersion = (user.tokenVersion || 0) + 1; // invalidate existing sessions
  await user.save();

  await logAudit({
    organization: user.organization,
    actor: user,
    action: 'PASSWORD_RESET',
    entityType: 'User',
    entityId: user._id,
    description: `${user.fullName} reset their password.`,
    req,
  });

  return sendSuccess(res, null, 'Password has been reset successfully. You can now log in.');
});

module.exports = { register, login, logout, getMe, verifyEmail, forgotPassword, resetPassword };

