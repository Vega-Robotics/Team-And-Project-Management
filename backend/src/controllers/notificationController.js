const Notification = require('../models/Notification');
const { AppError, asyncHandler } = require('../middleware/errorHandler');
const { sendSuccess } = require('../utils/apiResponse');

const listNotifications = asyncHandler(async (req, res) => {
  const filter = { organization: req.orgId, recipient: req.user._id };
  if (req.query.unreadOnly === 'true') filter.isRead = false;

  const [notifications, unreadCount] = await Promise.all([
    Notification.find(filter).sort({ createdAt: -1 }).limit(100).lean(),
    Notification.countDocuments({ organization: req.orgId, recipient: req.user._id, isRead: false }),
  ]);

  return sendSuccess(res, { notifications, unreadCount }, 'Notifications fetched.');
});

const markAsRead = asyncHandler(async (req, res) => {
  const notif = await Notification.findOneAndUpdate(
    { _id: req.params.id, organization: req.orgId, recipient: req.user._id },
    { $set: { isRead: true, readAt: new Date() } },
    { new: true }
  );
  if (!notif) throw new AppError('Notification not found.', 404);
  return sendSuccess(res, notif, 'Marked as read.');
});

const markAllAsRead = asyncHandler(async (req, res) => {
  await Notification.updateMany(
    { organization: req.orgId, recipient: req.user._id, isRead: false },
    { $set: { isRead: true, readAt: new Date() } }
  );
  return sendSuccess(res, null, 'All notifications marked as read.');
});

module.exports = { listNotifications, markAsRead, markAllAsRead };

