const Notification = require('../models/Notification');

async function createNotification({
  organization,
  recipient,
  type = 'general',
  title,
  message,
  relatedEntityType = '',
  relatedEntityId = null,
  actionUrl = '',
}) {
  if (!organization || !recipient) return null;
  return Notification.create({
    organization,
    recipient,
    type,
    title,
    message,
    relatedEntityType,
    relatedEntityId,
    actionUrl,
  });
}

async function notifyMany(recipients = [], payload = {}) {
  const uniqueIds = [...new Set(recipients.filter(Boolean).map((id) => String(id)))];
  if (uniqueIds.length === 0) return [];
  const docs = uniqueIds.map((recipient) => ({
    organization: payload.organization,
    recipient,
    type: payload.type || 'general',
    title: payload.title,
    message: payload.message,
    relatedEntityType: payload.relatedEntityType || '',
    relatedEntityId: payload.relatedEntityId || null,
    actionUrl: payload.actionUrl || '',
  }));
  return Notification.insertMany(docs);
}

module.exports = { createNotification, notifyMany };

