const express = require('express');
const ctrl = require('../controllers/attendanceController');
const { protect } = require('../middleware/auth');
const { requireRoles } = require('../middleware/authorize');
const { ROLES } = require('../constants/roles');

const router = express.Router();
router.use(protect);

router.get('/me/status', ctrl.getMyStatus);
router.post('/check-in', ctrl.checkIn);
router.post('/break/start', ctrl.startBreak);
router.post('/break/end', ctrl.endBreak);
router.post('/check-out', ctrl.checkOut);
router.get('/export', ctrl.exportAttendanceCSV);
router.get('/', ctrl.listAttendance);
router.post('/:id/correction-request', ctrl.requestCorrection);
router.patch('/:id/correct', requireRoles(ROLES.ADMIN), ctrl.adminCorrectAttendance);

module.exports = router;

