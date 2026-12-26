const express = require('express');
const authRoutes = require('./authRoutes');
const userRoutes = require('./userRoutes');
const invitationRoutes = require('./invitationRoutes');
const projectRoutes = require('./projectRoutes');
const taskRoutes = require('./taskRoutes');
const attendanceRoutes = require('./attendanceRoutes');
const timeLogRoutes = require('./timeLogRoutes');
const dailyUpdateRoutes = require('./dailyUpdateRoutes');
const reportRoutes = require('./reportRoutes');
const leaveRoutes = require('./leaveRoutes');
const paymentRoutes = require('./paymentRoutes');
const resourceRoutes = require('./resourceRoutes');
const assetRoutes = require('./assetRoutes');
const documentRoutes = require('./documentRoutes');
const notificationRoutes = require('./notificationRoutes');
const dashboardRoutes = require('./dashboardRoutes');
const auditLogRoutes = require('./auditLogRoutes');
const settingsRoutes = require('./settingsRoutes');

const router = express.Router();

router.get('/health', (req, res) => {
  res.json({ success: true, message: 'Vega Robotics API is healthy', timestamp: new Date().toISOString() });
});

router.use('/auth', authRoutes);
router.use('/users', userRoutes);
router.use('/invitations', invitationRoutes);
router.use('/projects', projectRoutes);
router.use('/tasks', taskRoutes);
router.use('/attendance', attendanceRoutes);
router.use('/time-logs', timeLogRoutes);
router.use('/daily-updates', dailyUpdateRoutes);
router.use('/reports', reportRoutes);
router.use('/leave-requests', leaveRoutes);
router.use('/payments', paymentRoutes);
router.use('/resources', resourceRoutes);
router.use('/assets', assetRoutes);
router.use('/documents', documentRoutes);
router.use('/notifications', notificationRoutes);
router.use('/dashboard', dashboardRoutes);
router.use('/audit-logs', auditLogRoutes);
router.use('/settings', settingsRoutes);

module.exports = router;

