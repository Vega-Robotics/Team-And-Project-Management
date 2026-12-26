const express = require('express');
const ctrl = require('../controllers/invitationController');
const { protect } = require('../middleware/auth');
const { requireRoles } = require('../middleware/authorize');
const { ROLES } = require('../constants/roles');

const router = express.Router();
router.use(protect, requireRoles(ROLES.ADMIN));

router.get('/', ctrl.listInvitations);
router.post('/', ctrl.createInvitation);
router.patch('/:id/revoke', ctrl.revokeInvitation);

module.exports = router;

