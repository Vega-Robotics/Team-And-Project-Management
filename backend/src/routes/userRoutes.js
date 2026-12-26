const express = require('express');
const { body } = require('express-validator');
const ctrl = require('../controllers/userController');
const { protect } = require('../middleware/auth');
const { requireRoles } = require('../middleware/authorize');
const { validateRequest } = require('../middleware/validate');
const { ROLES } = require('../constants/roles');

const router = express.Router();
router.use(protect);

router.get('/', ctrl.listUsers);
router.get('/:id', ctrl.getUserById);
router.post(
  '/',
  requireRoles(ROLES.ADMIN),
  [
    body('fullName').trim().notEmpty().withMessage('Full name is required.'),
    body('email').isEmail().withMessage('Valid email is required.'),
  ],
  validateRequest,
  ctrl.createUser
);
router.put('/:id', ctrl.updateUser);
router.patch('/:id/status', requireRoles(ROLES.ADMIN), ctrl.updateUserStatus);

module.exports = router;

