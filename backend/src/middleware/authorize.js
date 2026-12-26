const { ROLES } = require('../constants/roles');
const { AppError } = require('./errorHandler');
const Project = require('../models/Project');

function requireRoles(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) return next(new AppError('Authentication required.', 401));
    if (!allowedRoles.includes(req.user.role)) {
      return next(new AppError('You do not have permission to perform this action.', 403));
    }
    return next();
  };
}

function requirePermission(permissionKey) {
  return (req, res, next) => {
    if (!req.user) return next(new AppError('Authentication required.', 401));
    if (req.user.role === ROLES.ADMIN) return next();
    if (req.user.role === ROLES.MANAGER && req.user.permissions?.[permissionKey]) {
      return next();
    }
    return next(new AppError(`Missing required permission: ${permissionKey}.`, 403));
  };
}

function hasManagerOrAdmin(user) {
  return user && (user.role === ROLES.ADMIN || user.role === ROLES.MANAGER);
}

function canUserAccessPayments(user) {
  if (!user) return false;
  return user.role === ROLES.ADMIN || (user.role === ROLES.MANAGER && Boolean(user.permissions?.canAccessPayments));
}

function canUserApproveLeave(user) {
  if (!user) return false;
  return user.role === ROLES.ADMIN || (user.role === ROLES.MANAGER && Boolean(user.permissions?.canApproveLeave));
}

async function getAccessibleProjectIds(user) {
  if (user.role === ROLES.ADMIN) {
    const projects = await Project.find({ organization: user.organization._id || user.organization }).select('_id').lean();
    return projects.map((p) => p._id);
  }
  const filter = {
    organization: user.organization._id || user.organization,
    $or: [{ teamMembers: user._id }, { projectManager: user._id }],
  };
  const projects = await Project.find(filter).select('_id').lean();
  return projects.map((p) => p._id);
}

async function canAccessProject(user, projectId) {
  if (user.role === ROLES.ADMIN) {
    const p = await Project.findOne({ _id: projectId, organization: user.organization._id || user.organization }).select('_id');
    return Boolean(p);
  }
  const p = await Project.findOne({
    _id: projectId,
    organization: user.organization._id || user.organization,
    $or: [{ teamMembers: user._id }, { projectManager: user._id }],
  }).select('_id');
  return Boolean(p);
}

module.exports = {
  requireRoles,
  requirePermission,
  hasManagerOrAdmin,
  canUserAccessPayments,
  canUserApproveLeave,
  getAccessibleProjectIds,
  canAccessProject,
};

