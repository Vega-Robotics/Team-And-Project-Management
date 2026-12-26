const express = require('express');
const { body } = require('express-validator');
const ctrl = require('../controllers/taskController');
const { protect } = require('../middleware/auth');
const { requireRoles } = require('../middleware/authorize');
const { validateRequest } = require('../middleware/validate');
const { ROLES } = require('../constants/roles');

const router = express.Router();
router.use(protect);

router.get('/', ctrl.listTasks);
router.get('/:id', ctrl.getTaskById);
router.post(
  '/',
  requireRoles(ROLES.ADMIN, ROLES.MANAGER),
  [
    body('title').trim().notEmpty().withMessage('Task title is required.'),
    body('project').notEmpty().withMessage('Project is required.'),
    body('dueDate').notEmpty().withMessage('Due date is required.'),
  ],
  validateRequest,
  ctrl.createTask
);
router.put('/:id', ctrl.updateTask);
router.post('/:id/review', requireRoles(ROLES.ADMIN, ROLES.MANAGER), ctrl.reviewTask);
router.post('/:id/comments', ctrl.addTaskComment);
router.delete('/:id', requireRoles(ROLES.ADMIN, ROLES.MANAGER), ctrl.deleteTask);

module.exports = router;

