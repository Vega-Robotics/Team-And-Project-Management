const express = require('express');
const ctrl = require('../controllers/dailyUpdateController');
const { protect } = require('../middleware/auth');
const { requireRoles } = require('../middleware/authorize');
const { ROLES } = require('../constants/roles');

const router = express.Router();
router.use(protect);

router.get('/', ctrl.listDailyUpdates);
router.post('/', ctrl.upsertDailyUpdate);
router.patch('/:id/review', requireRoles(ROLES.ADMIN, ROLES.MANAGER), ctrl.reviewDailyUpdate);

module.exports = router;

