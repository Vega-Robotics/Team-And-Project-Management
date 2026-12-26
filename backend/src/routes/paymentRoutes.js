const express = require('express');
const ctrl = require('../controllers/paymentController');
const { protect } = require('../middleware/auth');
const { requirePermission } = require('../middleware/authorize');

const router = express.Router();
router.use(protect);

router.get('/', ctrl.listPayments);
router.get('/export', requirePermission('canAccessPayments'), ctrl.exportPaymentsCSV);
router.post('/', requirePermission('canAccessPayments'), ctrl.createPayment);
router.put('/:id', requirePermission('canAccessPayments'), ctrl.updatePayment);
router.post('/:id/partial', requirePermission('canAccessPayments'), ctrl.recordPartialPayment);

module.exports = router;

