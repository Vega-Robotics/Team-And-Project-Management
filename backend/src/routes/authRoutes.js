const express = require('express');
const { body } = require('express-validator');
const ctrl = require('../controllers/authController');
const { protect } = require('../middleware/auth');
const { authLimiter } = require('../middleware/rateLimit');
const { validateRequest } = require('../middleware/validate');

const router = express.Router();

router.post(
  '/register',
  authLimiter,
  [
    body('fullName').trim().isLength({ min: 2, max: 120 }).withMessage('Full name is required.'),
    body('email').isEmail().withMessage('Valid email address is required.'),
    body('password')
      .isLength({ min: 8 })
      .withMessage('Password must be at least 8 characters long.')
      .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/)
      .withMessage('Password must contain uppercase, lowercase, and a number.'),
    body('invitationCode').trim().notEmpty().withMessage('Organization or invitation code is required.'),
  ],
  validateRequest,
  ctrl.register
);

router.post(
  '/login',
  authLimiter,
  [
    body('email').isEmail().withMessage('Valid email is required.'),
    body('password').notEmpty().withMessage('Password is required.'),
  ],
  validateRequest,
  ctrl.login
);

router.post('/logout', ctrl.logout);
router.get('/me', protect, ctrl.getMe);
router.post('/verify-email', authLimiter, ctrl.verifyEmail);
router.post('/forgot-password', authLimiter, [body('email').isEmail().withMessage('Valid email is required.')], validateRequest, ctrl.forgotPassword);
router.post(
  '/reset-password',
  authLimiter,
  [
    body('email').isEmail().withMessage('Valid email is required.'),
    body('token').notEmpty().withMessage('Reset token is required.'),
    body('password').isLength({ min: 8 }).withMessage('Password must be at least 8 characters.'),
  ],
  validateRequest,
  ctrl.resetPassword
);

module.exports = router;

