const express = require('express');
const ctrl = require('../controllers/resourceController');
const { protect } = require('../middleware/auth');
const { requireRoles } = require('../middleware/authorize');
const { ROLES } = require('../constants/roles');

const router = express.Router();
router.use(protect, requireRoles(ROLES.ADMIN, ROLES.MANAGER));

router.get('/utilization', ctrl.getUtilization);
router.post('/allocations', requireRoles(ROLES.ADMIN), ctrl.upsertAllocation);
router.delete('/allocations/:id', requireRoles(ROLES.ADMIN), ctrl.deleteAllocation);

module.exports = router;

