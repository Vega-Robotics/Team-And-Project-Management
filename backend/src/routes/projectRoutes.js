const express = require('express');
const { body } = require('express-validator');
const ctrl = require('../controllers/projectController');
const { protect } = require('../middleware/auth');
const { requireRoles } = require('../middleware/authorize');
const { validateRequest } = require('../middleware/validate');
const { ROLES } = require('../constants/roles');

const router = express.Router();
router.use(protect);

router.get('/', ctrl.listProjects);
router.get('/:id', ctrl.getProjectById);
router.post(
  '/',
  requireRoles(ROLES.ADMIN),
  [
    body('name').trim().notEmpty().withMessage('Project name is required.'),
    body('startDate').notEmpty().withMessage('Start date is required.'),
    body('expectedCompletionDate').notEmpty().withMessage('Expected completion date is required.'),
  ],
  validateRequest,
  ctrl.createProject
);
router.put('/:id', requireRoles(ROLES.ADMIN, ROLES.MANAGER), ctrl.updateProject);
router.patch('/:id/archive', requireRoles(ROLES.ADMIN), ctrl.archiveProject);
router.post('/:id/members', requireRoles(ROLES.ADMIN, ROLES.MANAGER), ctrl.addProjectMember);
router.delete('/:id/members/:userId', requireRoles(ROLES.ADMIN, ROLES.MANAGER), ctrl.removeProjectMember);
router.post('/:id/milestones', requireRoles(ROLES.ADMIN, ROLES.MANAGER), ctrl.createMilestone);
router.put('/:id/milestones/:milestoneId', requireRoles(ROLES.ADMIN, ROLES.MANAGER), ctrl.updateMilestone);
router.delete('/:id/milestones/:milestoneId', requireRoles(ROLES.ADMIN), ctrl.deleteMilestone);

module.exports = router;

