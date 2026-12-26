const express = require('express');
const ctrl = require('../controllers/auditLogController');
const { protect } = require('../middleware/auth');
const { requireRoles } = require('../middleware/authorize');
const { ROLES } = require('../constants/roles');

const router = express.Router();
router.use(protect, requireRoles(ROLES.ADMIN));

router.get('/', ctrl.listAuditLogs);

module.exports = router;

