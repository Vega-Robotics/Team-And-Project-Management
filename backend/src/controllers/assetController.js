const Asset = require('../models/Asset');
const { AppError, asyncHandler } = require('../middleware/errorHandler');
const { sendSuccess } = require('../utils/apiResponse');
const { generateCode } = require('../utils/crypto');
const { logAudit } = require('../services/auditService');

const listAssets = asyncHandler(async (req, res) => {
  const { search, status, category, assignedTo } = req.query;
  const filter = { organization: req.orgId };
  if (status) filter.status = status;
  if (category) filter.category = category;
  if (assignedTo) filter.assignedTo = assignedTo;
  if (search) {
    const rx = new RegExp(search.trim(), 'i');
    filter.$or = [{ assetId: rx }, { name: rx }, { serialNumber: rx }, { category: rx }];
  }
  const assets = await Asset.find(filter)
    .populate('assignedTo', 'fullName employeeId department')
    .populate('project', 'name projectCode')
    .populate('history.user', 'fullName')
    .populate('history.actor', 'fullName')
    .sort({ createdAt: -1 })
    .lean();
  return sendSuccess(res, assets, 'Assets fetched.');
});

const createAsset = asyncHandler(async (req, res) => {
  const { name, category = 'Laptop', serialNumber = '', condition = 'New', purchaseValue = 0, notes = '' } = req.body;
  const asset = await Asset.create({
    organization: req.orgId,
    assetId: req.body.assetId || generateCode('AST', 5),
    name,
    category,
    serialNumber,
    condition,
    purchaseValue: Number(purchaseValue) || 0,
    notes,
    status: 'Available',
    history: [{ action: 'Updated', condition, notes: 'Asset registered', actor: req.user._id }],
  });

  await logAudit({
    organization: req.orgId,
    actor: req.user,
    action: 'ASSET_CREATED',
    entityType: 'Asset',
    entityId: asset._id,
    description: `Registered hardware asset ${asset.assetId} (${asset.name}).`,
    req,
  });

  return sendSuccess(res, asset, 'Hardware asset registered.', 201);
});

const assignAsset = asyncHandler(async (req, res) => {
  const { assignedTo, project = null, condition, notes = '' } = req.body;
  const asset = await Asset.findOne({ _id: req.params.id, organization: req.orgId });
  if (!asset) throw new AppError('Asset not found.', 404);

  asset.assignedTo = assignedTo || null;
  asset.project = project || null;
  asset.issueDate = assignedTo ? new Date() : null;
  asset.returnDate = assignedTo ? null : new Date();
  asset.status = assignedTo ? 'Assigned' : 'Available';
  if (condition) asset.condition = condition;
  asset.history.push({
    action: assignedTo ? 'Assigned' : 'Returned',
    user: assignedTo || null,
    project: project || null,
    condition: asset.condition,
    notes,
    actor: req.user._id,
  });
  await asset.save();

  await logAudit({
    organization: req.orgId,
    actor: req.user,
    action: assignedTo ? 'ASSET_ASSIGNED' : 'ASSET_RETURNED',
    entityType: 'Asset',
    entityId: asset._id,
    description: `${assignedTo ? 'Assigned' : 'Returned'} asset ${asset.assetId}.`,
    req,
  });

  return sendSuccess(res, asset, assignedTo ? 'Asset assigned.' : 'Asset returned.');
});

const updateAsset = asyncHandler(async (req, res) => {
  const asset = await Asset.findOne({ _id: req.params.id, organization: req.orgId });
  if (!asset) throw new AppError('Asset not found.', 404);
  for (const field of ['name', 'category', 'serialNumber', 'condition', 'status', 'purchaseValue', 'notes']) {
    if (req.body[field] !== undefined) asset[field] = req.body[field];
  }
  await asset.save();
  return sendSuccess(res, asset, 'Asset updated.');
});

const deleteAsset = asyncHandler(async (req, res) => {
  const asset = await Asset.findOneAndDelete({ _id: req.params.id, organization: req.orgId });
  if (!asset) throw new AppError('Asset not found.', 404);
  return sendSuccess(res, null, 'Asset deleted.');
});

module.exports = { listAssets, createAsset, assignAsset, updateAsset, deleteAsset };

