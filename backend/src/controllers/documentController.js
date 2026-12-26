const fs = require('fs');
const path = require('path');
const Document = require('../models/Document');
const Project = require('../models/Project');
const { ROLES } = require('../constants/roles');
const { env } = require('../config/env');
const { AppError, asyncHandler } = require('../middleware/errorHandler');
const { canAccessProject, getAccessibleProjectIds } = require('../middleware/authorize');
const { sendSuccess } = require('../utils/apiResponse');
const { notifyMany } = require('../services/notificationService');
const { logAudit } = require('../services/auditService');

const listDocuments = asyncHandler(async (req, res) => {
  const { project, category, search, approvalStatus } = req.query;
  const filter = { organization: req.orgId, isArchived: false };

  if (req.user.role !== ROLES.ADMIN) {
    const projectIds = await getAccessibleProjectIds(req.user);
    filter.project = { $in: projectIds };
    if (req.user.role === ROLES.MEMBER) {
      filter.accessLevel = 'project';
    } else {
      filter.accessLevel = { $in: ['project', 'managers_and_admin'] };
    }
  }
  if (project) filter.project = project;
  if (category) filter.category = category;
  if (approvalStatus) filter.approvalStatus = approvalStatus;
  if (search) {
    const rx = new RegExp(search.trim(), 'i');
    filter.$or = [{ title: rx }, { description: rx }, { originalFileName: rx }, { tags: rx }];
  }

  const docs = await Document.find(filter)
    .populate('project', 'name projectCode')
    .populate('uploadedBy', 'fullName role')
    .populate('comments.author', 'fullName role')
    .sort({ updatedAt: -1 })
    .lean();

  return sendSuccess(res, docs, 'Documents fetched.');
});

const uploadDocument = asyncHandler(async (req, res) => {
  const { title, description = '', project, category = 'Project requirements', externalUrl = '', version = '1.0', accessLevel = 'project', tags = [] } = req.body;

  const allowed = await canAccessProject(req.user, project);
  if (!allowed) throw new AppError('You do not have access to this project.', 403);
  if (!req.file && !externalUrl) throw new AppError('Please attach a file or provide an external document URL.', 400);

  const filePath = req.file ? path.relative(env.UPLOAD_DIR, req.file.path) : '';
  const storageType = req.file ? 'local' : 'external';

  const doc = await Document.create({
    organization: req.orgId,
    title: title.trim(),
    description,
    project,
    category,
    uploadedBy: req.user._id,
    filePath,
    storageType,
    originalFileName: req.file?.originalname || '',
    externalUrl: externalUrl.trim(),
    mimeType: req.file?.mimetype || '',
    fileSize: req.file?.size || 0,
    currentVersion: version,
    versions: [
      {
        version,
        filePath,
        originalFileName: req.file?.originalname || '',
        externalUrl: externalUrl.trim(),
        mimeType: req.file?.mimetype || '',
        size: req.file?.size || 0,
        uploadedBy: req.user._id,
        changeNote: 'Initial upload',
      },
    ],
    accessLevel,
    tags: Array.isArray(tags) ? tags : String(tags).split(',').map((s) => s.trim()).filter(Boolean),
  });

  const proj = await Project.findById(project).select('name teamMembers').lean();
  if (proj?.teamMembers?.length) {
    await notifyMany(
      proj.teamMembers.filter((id) => String(id) !== String(req.user._id)),
      {
        organization: req.orgId,
        type: 'document_added',
        title: 'New Project Document',
        message: `"${doc.title}" was uploaded to ${proj.name}.`,
        relatedEntityType: 'document',
        relatedEntityId: doc._id,
        actionUrl: '/documents',
      }
    );
  }

  await logAudit({
    organization: req.orgId,
    actor: req.user,
    action: 'DOCUMENT_UPLOADED',
    entityType: 'Document',
    entityId: doc._id,
    description: `Uploaded document "${doc.title}" (${category}).`,
    req,
  });

  return sendSuccess(res, doc, 'Document uploaded successfully.', 201);
});

const uploadNewVersion = asyncHandler(async (req, res) => {
  const doc = await Document.findOne({ _id: req.params.id, organization: req.orgId });
  if (!doc) throw new AppError('Document not found.', 404);
  const allowed = await canAccessProject(req.user, doc.project);
  if (!allowed) throw new AppError('Access denied.', 403);

  const { version, changeNote = 'Updated version', externalUrl = '' } = req.body;
  if (!req.file && !externalUrl) throw new AppError('Provide a file or external link for the new version.', 400);

  const newFilePath = req.file ? path.relative(env.UPLOAD_DIR, req.file.path) : '';
  const ver = version || `${parseFloat(doc.currentVersion || '1.0') + 0.1}`;
  doc.versions.push({
    version: ver,
    filePath: newFilePath,
    originalFileName: req.file?.originalname || '',
    externalUrl: externalUrl.trim(),
    mimeType: req.file?.mimetype || '',
    size: req.file?.size || 0,
    uploadedBy: req.user._id,
    changeNote,
  });
  doc.currentVersion = ver;
  doc.filePath = newFilePath;
  doc.originalFileName = req.file?.originalname || doc.originalFileName;
  doc.externalUrl = externalUrl.trim() || doc.externalUrl;
  doc.mimeType = req.file?.mimetype || doc.mimeType;
  doc.fileSize = req.file?.size || doc.fileSize;
  await doc.save();

  return sendSuccess(res, doc, `Version ${ver} uploaded.`);
});

const downloadDocument = asyncHandler(async (req, res) => {
  const doc = await Document.findOne({ _id: req.params.id, organization: req.orgId }).lean();
  if (!doc) throw new AppError('Document not found.', 404);

  const allowed = await canAccessProject(req.user, doc.project);
  if (!allowed) throw new AppError('Access denied.', 403);
  if (req.user.role === ROLES.MEMBER && doc.accessLevel !== 'project') {
    throw new AppError('You do not have permission to download this document.', 403);
  }
  if (req.user.role === ROLES.MANAGER && doc.accessLevel === 'admin_only') {
    throw new AppError('This document is restricted to admins.', 403);
  }
  if (doc.storageType === 'external' && doc.externalUrl) {
    return res.redirect(doc.externalUrl);
  }

  const absPath = path.resolve(env.UPLOAD_DIR, doc.filePath);
  if (!absPath.startsWith(env.UPLOAD_DIR) || !fs.existsSync(absPath)) {
    throw new AppError('Stored file not found on server.', 404);
  }
  const inline = req.query.preview === 'true';
  res.setHeader('Content-Type', doc.mimeType || 'application/octet-stream');
  res.setHeader('Content-Disposition', `${inline ? 'inline' : 'attachment'}; filename="${doc.originalFileName || doc.title}"`);
  return fs.createReadStream(absPath).pipe(res);
});

const addDocumentComment = asyncHandler(async (req, res) => {
  const doc = await Document.findOne({ _id: req.params.id, organization: req.orgId });
  if (!doc) throw new AppError('Document not found.', 404);
  doc.comments.push({ author: req.user._id, text: req.body.text });
  await doc.save();
  const updated = await Document.findById(doc._id).populate('comments.author', 'fullName role').lean();
  return sendSuccess(res, updated.comments, 'Comment added.', 201);
});

const archiveDocument = asyncHandler(async (req, res) => {
  const doc = await Document.findOne({ _id: req.params.id, organization: req.orgId });
  if (!doc) throw new AppError('Document not found.', 404);
  doc.isArchived = true;
  doc.approvalStatus = 'Archived';
  await doc.save();
  await logAudit({
    organization: req.orgId,
    actor: req.user,
    action: 'DOCUMENT_ARCHIVED',
    entityType: 'Document',
    entityId: doc._id,
    description: `Archived document "${doc.title}".`,
    req,
  });
  return sendSuccess(res, null, 'Document archived.');
});

module.exports = { listDocuments, uploadDocument, uploadNewVersion, downloadDocument, addDocumentComment, archiveDocument };

