import mongoose from 'mongoose';
import Notification, { NOTIFICATION_TYPES } from '../models/Notification.js';
import { createNotificationRecord } from '../utils/notifications.js';
import {
  DEFAULT_LIMIT,
  MAX_LIMIT,
  badRequest,
  forbiddenError,
  notFoundError,
  parsePositiveIntParam,
  rejectOperatorKeys,
  requireStringParam,
} from '../utils/validation.js';

const PROJECT_FIELDS = 'title category status';

const populateNotification = (query) =>
  query.populate('relatedProject', PROJECT_FIELDS);

// @desc  Create a notification (recipient defaults to caller; only admin may notify others directly)
// @route POST /api/notifications
// @access Private
export const createNotification = async (req, res, next) => {
  try {
    const body = req.body || {};
    const details = {};

    let recipientId = req.user._id;
    if (body.recipient !== undefined && body.recipient !== null && body.recipient !== '') {
      if (typeof body.recipient !== 'string' || !mongoose.isValidObjectId(body.recipient)) {
        details.recipient = 'recipient must be a valid user ID';
      } else if (
        body.recipient !== req.user._id.toString() &&
        req.user.role !== 'admin'
      ) {
        throw forbiddenError('You can only create notifications for yourself');
      } else {
        recipientId = body.recipient;
      }
    }

    if (typeof body.title !== 'string' || !body.title.trim()) {
      details.title = 'Notification title is required';
    } else if (body.title.trim().length > 160) {
      details.title = 'Notification title must be at most 160 characters';
    }

    if (typeof body.message !== 'string' || !body.message.trim()) {
      details.message = 'Notification message is required';
    } else if (body.message.trim().length > 500) {
      details.message = 'Notification message must be at most 500 characters';
    }

    let type = 'general';
    if (body.type !== undefined) {
      if (typeof body.type !== 'string' || !NOTIFICATION_TYPES.includes(body.type)) {
        details.type = `type must be one of: ${NOTIFICATION_TYPES.join(', ')}`;
      } else {
        type = body.type;
      }
    }

    const optionalObjectIds = {};
    for (const field of ['relatedProject', 'relatedRequest', 'relatedTask']) {
      const val = body[field];
      if (val === undefined || val === null || val === '') {
        optionalObjectIds[field] = null;
      } else if (typeof val !== 'string' || !mongoose.isValidObjectId(val)) {
        details[field] = `${field} must be a valid ID`;
      } else {
        optionalObjectIds[field] = val;
      }
    }

    if (Object.keys(details).length > 0) {
      throw badRequest('Validation failed', details);
    }

    const created = await createNotificationRecord({
      recipient: recipientId,
      title: body.title.trim(),
      message: body.message.trim(),
      type,
      ...optionalObjectIds,
    });

    const populated = await populateNotification(Notification.findById(created._id));
    res.status(201).json({ success: true, notification: populated });
  } catch (err) {
    next(err);
  }
};

// @desc  Get the signed-in user's notifications + unread count
// @route GET /api/notifications
// @access Private
export const getMyNotifications = async (req, res, next) => {
  try {
    const details = {};
    rejectOperatorKeys(req.query, details);

    const unreadOnly = requireStringParam(req.query.unreadOnly, 'unreadOnly', details);
    const type = requireStringParam(req.query.type, 'type', details);

    if (type !== undefined && type.trim() !== '' && !NOTIFICATION_TYPES.includes(type.trim())) {
      details.type = `type must be one of: ${NOTIFICATION_TYPES.join(', ')}`;
    }
    if (
      unreadOnly !== undefined &&
      unreadOnly.trim() !== '' &&
      unreadOnly !== 'true' &&
      unreadOnly !== 'false'
    ) {
      details.unreadOnly = 'unreadOnly must be true or false';
    }

    const page = Math.max(1, parsePositiveIntParam(req.query.page, 'page', 1, details));
    const limit = Math.min(
      MAX_LIMIT,
      Math.max(1, parsePositiveIntParam(req.query.limit, 'limit', DEFAULT_LIMIT, details))
    );

    if (Object.keys(details).length > 0) {
      throw badRequest('Validation failed', details);
    }

    const filter = { recipient: req.user._id };
    if (unreadOnly === 'true') {
      filter.isRead = false;
    }
    if (type?.trim()) {
      filter.type = type.trim();
    }

    const [total, unreadCount, notifications] = await Promise.all([
      Notification.countDocuments(filter),
      Notification.countDocuments({ recipient: req.user._id, isRead: false }),
      populateNotification(
        Notification.find(filter)
          .sort({ createdAt: -1, _id: -1 })
          .skip((page - 1) * limit)
          .limit(limit)
      ),
    ]);

    const totalPages = Math.max(1, Math.ceil(total / limit));

    res.json({
      success: true,
      notifications,
      unreadCount,
      pagination: {
        page,
        limit,
        total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPrevPage: page > 1,
      },
    });
  } catch (err) {
    next(err);
  }
};

// @desc  Mark a single notification as read (recipient only)
// @route PUT /api/notifications/:id/read
// @access Private
export const markNotificationAsRead = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      throw notFoundError('Notification not found');
    }

    const notification = await Notification.findById(req.params.id);
    if (!notification) {
      throw notFoundError('Notification not found');
    }

    if (notification.recipient.toString() !== req.user._id.toString()) {
      throw forbiddenError('You do not have permission to access this notification');
    }

    if (!notification.isRead) {
      notification.isRead = true;
      await notification.save();
    }

    const populated = await populateNotification(Notification.findById(notification._id));
    const unreadCount = await Notification.countDocuments({
      recipient: req.user._id,
      isRead: false,
    });

    res.json({
      success: true,
      notification: populated,
      unreadCount,
    });
  } catch (err) {
    next(err);
  }
};

// @desc  Mark all of the signed-in user's notifications as read
// @route PUT /api/notifications/read-all
// @access Private
export const markAllNotificationsAsRead = async (req, res, next) => {
  try {
    const result = await Notification.updateMany(
      { recipient: req.user._id, isRead: false },
      { $set: { isRead: true } }
    );

    res.json({
      success: true,
      modifiedCount: result.modifiedCount ?? 0,
      unreadCount: 0,
    });
  } catch (err) {
    next(err);
  }
};

// @desc  Delete a single notification (recipient only)
// @route DELETE /api/notifications/:id
// @access Private
export const deleteNotification = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      throw notFoundError('Notification not found');
    }

    const notification = await Notification.findById(req.params.id);
    if (!notification) {
      throw notFoundError('Notification not found');
    }

    if (notification.recipient.toString() !== req.user._id.toString()) {
      throw forbiddenError('You do not have permission to delete this notification');
    }

    await Notification.deleteOne({ _id: notification._id });
    const unreadCount = await Notification.countDocuments({
      recipient: req.user._id,
      isRead: false,
    });

    res.json({
      success: true,
      message: 'Notification deleted successfully',
      unreadCount,
    });
  } catch (err) {
    next(err);
  }
};
