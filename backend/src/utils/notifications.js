import Notification from '../models/Notification.js';

/**
 * Create and persist an in-app notification for a recipient.
 * Returns the saved Notification document.
 */
export const createNotificationRecord = async ({
  recipient,
  title,
  message,
  type = 'general',
  relatedProject = null,
  relatedRequest = null,
  relatedTask = null,
}) => {
  const notification = new Notification({
    recipient,
    title,
    message,
    type,
    relatedProject,
    relatedRequest,
    relatedTask,
    isRead: false,
  });
  await notification.save();
  return notification;
};

/**
 * Best-effort event notification helper so domain mutations (join requests,
 * task updates) still succeed even if notification delivery logs an error.
 */
export const notifyUser = async (payload) => {
  try {
    if (!payload?.recipient) return null;
    return await createNotificationRecord(payload);
  } catch (err) {
    console.error('Failed to deliver notification:', err);
    return null;
  }
};
