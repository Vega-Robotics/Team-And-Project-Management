const express = require('express');
const ctrl = require('../controllers/timeLogController');
const { protect } = require('../middleware/auth');

const router = express.Router();
router.use(protect);

router.get('/', ctrl.listTimeLogs);
router.post('/', ctrl.createTimeLog);
router.delete('/:id', ctrl.deleteTimeLog);

module.exports = router;

