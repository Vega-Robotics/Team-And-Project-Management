const express = require('express');
const ctrl = require('../controllers/reportController');
const { protect } = require('../middleware/auth');
const { requireRoles } = require('../middleware/authorize');
const { ROLES } = require('../constants/roles');

const router = express.Router();
router.use(protect);

router.get('/jobs', requireRoles(ROLES.ADMIN), ctrl.listScheduledJobs);
router.get('/', requireRoles(ROLES.ADMIN, ROLES.MANAGER), ctrl.listReports);
router.get('/:id', requireRoles(ROLES.ADMIN, ROLES.MANAGER), ctrl.getReportById);
router.post('/generate', requireRoles(ROLES.ADMIN, ROLES.MANAGER), ctrl.createReport);
router.get('/:id/export', requireRoles(ROLES.ADMIN, ROLES.MANAGER), ctrl.exportReport);
router.delete('/:id', requireRoles(ROLES.ADMIN), ctrl.deleteReport);

module.exports = router;

