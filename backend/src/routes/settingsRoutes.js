const express = require('express');
const ctrl = require('../controllers/settingsController');
const { protect } = require('../middleware/auth');
const { requireRoles } = require('../middleware/authorize');
const { ROLES } = require('../constants/roles');

const router = express.Router();
router.use(protect);

router.get('/', ctrl.getSettings);
router.put('/', requireRoles(ROLES.ADMIN), ctrl.updateSettings);

module.exports = router;

