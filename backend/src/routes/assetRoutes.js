const express = require('express');
const ctrl = require('../controllers/assetController');
const { protect } = require('../middleware/auth');
const { requireRoles } = require('../middleware/authorize');
const { ROLES } = require('../constants/roles');

const router = express.Router();
router.use(protect);

router.get('/', ctrl.listAssets);
router.post('/', requireRoles(ROLES.ADMIN), ctrl.createAsset);
router.put('/:id', requireRoles(ROLES.ADMIN), ctrl.updateAsset);
router.post('/:id/assign', requireRoles(ROLES.ADMIN), ctrl.assignAsset);
router.delete('/:id', requireRoles(ROLES.ADMIN), ctrl.deleteAsset);

module.exports = router;

