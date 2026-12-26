const jwt = require('jsonwebtoken');
const User = require('../models/User');
const OrganizationSettings = require('../models/OrganizationSettings');
const { env } = require('../config/env');
const { ACCOUNT_STATUS } = require('../constants/roles');
const { AppError, asyncHandler } = require('./errorHandler');
const { safeEqual } = require('../utils/crypto');

const protect = asyncHandler(async (req, res, next) => {
  let token = req.cookies?.[env.COOKIE_NAME];
  if (!token && req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
    token = req.headers.authorization.split(' ')[1];
  }
  if (!token) {
    throw new AppError('Authentication required. Please log in.', 401);
  }

  let decoded;
  try {
    decoded = jwt.verify(token, env.JWT_SECRET);
  } catch {
    throw new AppError('Invalid or expired session. Please log in again.', 401);
  }

  const user = await User.findById(decoded.sub).populate('organization', 'name code isActive logoUrl');
  if (!user) {
    throw new AppError('Account no longer exists.', 401);
  }
  if (user.tokenVersion !== decoded.tv) {
    throw new AppError('Session revoked. Please log in again.', 401);
  }
  if (user.accountStatus !== ACCOUNT_STATUS.ACTIVE) {
    throw new AppError(`Your account is currently ${user.accountStatus}. Contact your administrator.`, 403);
  }
  if (!user.organization || !user.organization.isActive) {
    throw new AppError('Organization is inactive.', 403);
  }

  // CSRF defense-in-depth for state-changing cookie-authenticated requests
  const usesCookieAuth = Boolean(req.cookies?.[env.COOKIE_NAME]) && !req.headers.authorization;
  const mutating = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method);
  if (usesCookieAuth && mutating) {
    const csrfCookie = req.cookies?.[env.CSRF_COOKIE_NAME];
    const csrfHeader = req.headers['x-csrf-token'];
    if (csrfCookie && csrfHeader && !safeEqual(csrfCookie, csrfHeader)) {
      throw new AppError('Invalid CSRF token.', 403);
    }
  }

  req.user = user;
  req.orgId = user.organization._id;
  req.orgSettings = await OrganizationSettings.findOne({ organization: req.orgId }).lean();
  req.orgTimezone = req.orgSettings?.timezone || env.ORGANIZATION_TIMEZONE;
  next();
});

module.exports = { protect };

