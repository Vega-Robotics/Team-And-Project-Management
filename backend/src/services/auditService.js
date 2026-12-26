const AuditLog = require('../models/AuditLog');

async function logAudit({
  organization,
  actor = null,
  action,
  entityType,
  entityId = '',
  description = '',
  metadata = {},
  req = null,
}) {
  try {
    await AuditLog.create({
      organization: organization || actor?.organization?._id || actor?.organization,
      actor: actor?._id || null,
      actorName: actor?.fullName || 'System',
      actorRole: actor?.role || 'system',
      action,
      entityType,
      entityId: String(entityId || ''),
      description,
      metadata,
      ipAddress: req?.ip || req?.headers?.['x-forwarded-for'] || '',
      userAgent: req?.headers?.['user-agent'] || '',
    });
  } catch (err) {
    console.error('[AuditLog Error]', err.message);
  }
}

module.exports = { logAudit };

