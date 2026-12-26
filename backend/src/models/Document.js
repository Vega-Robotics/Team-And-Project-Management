const mongoose = require('mongoose');
const { DOCUMENT_CATEGORIES } = require('../constants/roles');

const versionSchema = new mongoose.Schema(
  {
    version: { type: String, required: true },
    filePath: { type: String, default: '' },
    originalFileName: { type: String, default: '' },
    externalUrl: { type: String, default: '' },
    mimeType: { type: String, default: '' },
    size: { type: Number, default: 0 },
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    changeNote: { type: String, default: '' },
    uploadedAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const commentSchema = new mongoose.Schema(
  {
    author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    text: { type: String, required: true, trim: true, maxlength: 2000 },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const documentSchema = new mongoose.Schema(
  {
    organization: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    description: { type: String, default: '' },
    project: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
    category: { type: String, enum: DOCUMENT_CATEGORIES, default: 'Project requirements' },
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    filePath: { type: String, default: '' }, // private local path or Cloudinary public_id
    storageType: { type: String, enum: ['local', 'cloudinary', 'external'], default: 'local' },
    originalFileName: { type: String, default: '' },
    externalUrl: { type: String, default: '' },
    mimeType: { type: String, default: '' },
    fileSize: { type: Number, default: 0 },
    currentVersion: { type: String, default: '1.0' },
    versions: { type: [versionSchema], default: [] },
    accessLevel: { type: String, enum: ['project', 'managers_and_admin', 'admin_only'], default: 'project' },
    approvalStatus: { type: String, enum: ['Draft', 'Pending Approval', 'Approved', 'Archived'], default: 'Approved' },
    isArchived: { type: Boolean, default: false, index: true },
    comments: { type: [commentSchema], default: [] },
    tags: { type: [String], default: [] },
  },
  { timestamps: true }
);

documentSchema.index({ organization: 1, project: 1, category: 1 });

module.exports = mongoose.model('Document', documentSchema);

