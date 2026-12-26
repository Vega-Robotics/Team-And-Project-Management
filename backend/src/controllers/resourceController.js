const ResourceAllocation = require('../models/ResourceAllocation');
const { AppError, asyncHandler } = require('../middleware/errorHandler');
const { sendSuccess } = require('../utils/apiResponse');
const { getWeekBounds } = require('../utils/dateUtils');
const { computeResourceUtilization } = require('../services/resourceService');
const { logAudit } = require('../services/auditService');

const getUtilization = asyncHandler(async (req, res) => {
  const { weekStartKey, weekEndKey, department = '', skill = '', project = '' } = req.query;
  const result = await computeResourceUtilization({
    orgId: req.orgId,
    weekStartKey,
    weekEndKey,
    timeZone: req.orgTimezone,
    workingDays: req.orgSettings?.workingDays || [1, 2, 3, 4, 5],
    standardHoursPerDay: req.orgSettings?.standardHoursPerDay || 8,
    department,
    skill,
    projectId: project,
  });
  return sendSuccess(res, result, 'Resource utilization calculated.');
});

const upsertAllocation = asyncHandler(async (req, res) => {
  const { user, project, weekStartKey, allocatedHours, notes = '' } = req.body;
  const bounds = weekStartKey
    ? getWeekBounds(new Date(`${weekStartKey}T12:00:00.000Z`), req.orgTimezone)
    : getWeekBounds(new Date(), req.orgTimezone);

  const allocation = await ResourceAllocation.findOneAndUpdate(
    { organization: req.orgId, user, project, weekStartKey: bounds.startKey },
    {
      $set: {
        weekEndKey: bounds.endKey,
        allocatedHours: Math.max(0, Number(allocatedHours) || 0),
        notes,
        assignedBy: req.user._id,
      },
    },
    { upsert: true, new: true }
  )
    .populate('user', 'fullName employeeId')
    .populate('project', 'name projectCode');

  await logAudit({
    organization: req.orgId,
    actor: req.user,
    action: 'RESOURCE_ALLOCATED',
    entityType: 'ResourceAllocation',
    entityId: allocation._id,
    description: `Allocated ${allocation.allocatedHours}h for week ${bounds.startKey}.`,
    req,
  });

  return sendSuccess(res, allocation, 'Resource allocation saved.');
});

const deleteAllocation = asyncHandler(async (req, res) => {
  const deleted = await ResourceAllocation.findOneAndDelete({ _id: req.params.id, organization: req.orgId });
  if (!deleted) throw new AppError('Allocation not found.', 404);
  return sendSuccess(res, null, 'Allocation removed.');
});

module.exports = { getUtilization, upsertAllocation, deleteAllocation };

