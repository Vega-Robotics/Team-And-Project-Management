const express = require('express');
const ctrl = require('../controllers/documentController');
const { protect } = require('../middleware/auth');
const { requireRoles } = require('../middleware/authorize');
const { upload } = require('../middleware/upload');
const { ROLES } = require('../constants/roles');

const router = express.Router();
router.use(protect);

router.get('/', ctrl.listDocuments);
router.post('/', upload.single('file'), ctrl.uploadDocument);
router.post('/:id/versions', upload.single('file'), ctrl.uploadNewVersion);
router.get('/:id/download', ctrl.downloadDocument);
router.post('/:id/comments', ctrl.addDocumentComment);
router.patch('/:id/archive', requireRoles(ROLES.ADMIN), ctrl.archiveDocument);

module.exports = router;

