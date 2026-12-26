const AuditLog = require('../models/AuditLog');
const { asyncHandler } = require('../middleware/errorHandler');
const { sendSuccess } = require('../utils/apiResponse');
const { parsePagination, buildMeta } = require('../utils/pagination');

const listAuditLogs = asyncHandler(async (req, res) => {
  const { action, entityType, search } = req.query;
  const { page, limit, skip } = parsePagination(req.query, { page: 1, limit: 40, maxLimit: 200 });

  const filter = { organization: req.orgId };
  if (action) filter.action = action;
  if (entityType) filter.entityType = entityType;
  if (search) {
    const rx = new RegExp(search.trim(), 'i');
    filter.$or = [{ description: rx }, { actorName: rx }, { action: rx }, { entityId: rx }];
  }

  const [logs, total] = await Promise.all([
    AuditLog.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    AuditLog.countDocuments(filter),
  ]);

  return sendSuccess(res, logs, 'Audit logs fetched.', 200, buildMeta(total, page, limit));
});

module.exports = { listAuditLogs };

