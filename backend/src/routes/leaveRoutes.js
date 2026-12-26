const express = require('express');
const path = require('path');
const fs = require('fs');
const ctrl = require('../controllers/leaveController');
const { protect } = require('../middleware/auth');
const { upload } = require('../middleware/upload');
const { env } = require('../config/env');
const { AppError } = require('../middleware/errorHandler');

const router = express.Router();
router.use(protect);

router.get('/', ctrl.listLeaveRequests);
router.get('/attachment/:filename', (req, res, next) => {
  const abs = path.resolve(env.UPLOAD_DIR, String(req.orgId), path.basename(req.params.filename));
  if (!abs.startsWith(env.UPLOAD_DIR) || !fs.existsSync(abs)) {
    return next(new AppError('Attachment not found.', 404));
  }
  return res.download(abs);
});
router.get('/:id', ctrl.getLeaveById);
router.post('/', upload.single('attachment'), ctrl.createLeaveRequest);
router.patch('/:id/review', ctrl.reviewLeaveRequest);
router.patch('/:id/cancel', ctrl.cancelLeaveRequest);

module.exports = router;

