const express = require('express');
const ctrl = require('../controllers/dashboardController');
const { protect } = require('../middleware/auth');
const { requireRoles } = require('../middleware/authorize');
const { ROLES } = require('../constants/roles');

const router = express.Router();
router.use(protect);

router.get('/admin', requireRoles(ROLES.ADMIN, ROLES.MANAGER), ctrl.getAdminDashboard);
router.get('/member', ctrl.getMemberDashboard);

module.exports = router;

