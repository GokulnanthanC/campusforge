import mongoose from 'mongoose';
import JoinRequest, { JOIN_REQUEST_STATUSES } from '../models/JoinRequest.js';
import Project from '../models/Project.js';
import { notifyUser } from '../utils/notifications.js';
import {
  DEFAULT_LIMIT,
  MAX_LIMIT,
  badRequest,
  conflictError,
  forbiddenError,
  notFoundError,
  parsePositiveIntParam,
  rejectOperatorKeys,
  requireStringParam,
} from '../utils/validation.js';

const PUBLIC_STUDENT_FIELDS = 'fullName collegeName department yearOfStudy skills profilePicture';
const PUBLIC_OWNER_FIELDS = 'fullName collegeName department yearOfStudy profilePicture';
const PROJECT_SUMMARY_FIELDS = 'title description category status teamSize teamMembers owner deadline';

const populateJoinRequest = (query) =>
  query
    .populate('student', PUBLIC_STUDENT_FIELDS)
    .populate({
      path: 'project',
      select: PROJECT_SUMMARY_FIELDS,
      populate: { path: 'owner', select: PUBLIC_OWNER_FIELDS },
    });

// @desc  Request to join a project
// @route POST /api/projects/:id/join
// @access Private
export const createJoinRequest = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      throw notFoundError('Project not found');
    }

    const project = await Project.findById(req.params.id);
    if (!project) {
      throw notFoundError('Project not found');
    }

    if (project.owner.toString() === req.user._id.toString()) {
      throw badRequest('Project owners cannot request to join their own project');
    }

    if (project.status === 'completed' || project.status === 'archived') {
      throw badRequest('This project is no longer accepting join requests');
    }

    const alreadyMember =
      Array.isArray(project.teamMembers) &&
      project.teamMembers.some((memberId) => memberId.toString() === req.user._id.toString());
    if (alreadyMember) {
      throw conflictError('You are already a member of this project');
    }

    const existing = await JoinRequest.findOne({
      project: project._id,
      student: req.user._id,
    });
    if (existing) {
      if (existing.status === 'accepted') {
        throw conflictError('You are already a member of this project');
      }
      if (existing.status === 'rejected') {
        throw conflictError('Your previous request to join this project was declined');
      }
      throw conflictError('You have already requested to join this project');
    }

    const rawMessage = req.body?.message;
    let message = '';
    if (rawMessage !== undefined && rawMessage !== null) {
      if (typeof rawMessage !== 'string') {
        throw badRequest('Validation failed', { message: 'Message must be a string' });
      }
      message = rawMessage.trim();
      if (message.length > 500) {
        throw badRequest('Validation failed', {
          message: 'Message must be at most 500 characters',
        });
      }
    }

    const joinRequest = new JoinRequest({
      project: project._id,
      student: req.user._id,
      message,
      requestedAt: new Date(),
      status: 'pending',
    });
    await joinRequest.save();

    await notifyUser({
      recipient: project.owner,
      title: 'New join request',
      message: `${req.user.fullName} requested to join "${project.title}".`,
      type: 'join_request_received',
      relatedProject: project._id,
      relatedRequest: joinRequest._id,
    });

    const populated = await populateJoinRequest(JoinRequest.findById(joinRequest._id));
    res.status(201).json({ success: true, joinRequest: populated });
  } catch (err) {
    next(err);
  }
};

// @desc  Get the signed-in student's own join requests
// @route GET /api/join-requests/my
// @access Private
export const getMyJoinRequests = async (req, res, next) => {
  try {
    const details = {};
    rejectOperatorKeys(req.query, details);

    const status = requireStringParam(req.query.status, 'status', details);
    if (status !== undefined && status.trim() !== '' && !JOIN_REQUEST_STATUSES.includes(status.trim())) {
      details.status = `status must be one of: ${JOIN_REQUEST_STATUSES.join(', ')}`;
    }

    const page = Math.max(1, parsePositiveIntParam(req.query.page, 'page', 1, details));
    const limit = Math.min(
      MAX_LIMIT,
      Math.max(1, parsePositiveIntParam(req.query.limit, 'limit', DEFAULT_LIMIT, details))
    );

    if (Object.keys(details).length > 0) {
      throw badRequest('Validation failed', details);
    }

    const filter = { student: req.user._id };
    if (status?.trim()) {
      filter.status = status.trim();
    }

    const total = await JoinRequest.countDocuments(filter);
    const totalPages = Math.max(1, Math.ceil(total / limit));

    const joinRequests = await populateJoinRequest(
      JoinRequest.find(filter)
        .sort({ requestedAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
    );

    res.json({
      success: true,
      joinRequests,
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

// @desc  Get incoming join requests for a project (project owner only)
// @route GET /api/projects/:id/requests
// @access Private
export const getProjectRequests = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      throw notFoundError('Project not found');
    }

    const project = await Project.findById(req.params.id)
      .populate('owner', PUBLIC_OWNER_FIELDS)
      .populate('teamMembers', PUBLIC_OWNER_FIELDS);
    if (!project) {
      throw notFoundError('Project not found');
    }

    const ownerId =
      typeof project.owner === 'object' && project.owner._id
        ? project.owner._id.toString()
        : project.owner.toString();
    if (ownerId !== req.user._id.toString()) {
      throw forbiddenError('Only the project owner can view incoming join requests');
    }

    const details = {};
    rejectOperatorKeys(req.query, details);

    const status = requireStringParam(req.query.status, 'status', details);
    if (status !== undefined && status.trim() !== '' && !JOIN_REQUEST_STATUSES.includes(status.trim())) {
      details.status = `status must be one of: ${JOIN_REQUEST_STATUSES.join(', ')}`;
    }

    const page = Math.max(1, parsePositiveIntParam(req.query.page, 'page', 1, details));
    const limit = Math.min(
      MAX_LIMIT,
      Math.max(1, parsePositiveIntParam(req.query.limit, 'limit', DEFAULT_LIMIT, details))
    );

    if (Object.keys(details).length > 0) {
      throw badRequest('Validation failed', details);
    }

    const filter = { project: project._id };
    if (status?.trim()) {
      filter.status = status.trim();
    }

    const total = await JoinRequest.countDocuments(filter);
    const totalPages = Math.max(1, Math.ceil(total / limit));

    const joinRequests = await populateJoinRequest(
      JoinRequest.find(filter)
        .sort({ requestedAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
    );

    res.json({
      success: true,
      project,
      joinRequests,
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

// @desc  Accept a join request (project owner only)
// @route PUT /api/join-requests/:id/accept
// @access Private
export const acceptJoinRequest = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      throw notFoundError('Join request not found');
    }

    const joinRequest = await JoinRequest.findById(req.params.id);
    if (!joinRequest) {
      throw notFoundError('Join request not found');
    }

    const project = await Project.findById(joinRequest.project);
    if (!project) {
      throw notFoundError('Project not found');
    }

    if (project.owner.toString() !== req.user._id.toString()) {
      throw forbiddenError('Only the project owner can accept join requests');
    }

    if (joinRequest.status !== 'pending') {
      throw badRequest(`Cannot accept a request that is already ${joinRequest.status}`);
    }

    const currentMembers = Array.isArray(project.teamMembers) ? project.teamMembers : [];
    const alreadyMember = currentMembers.some(
      (memberId) => memberId.toString() === joinRequest.student.toString()
    );

    if (!alreadyMember && currentMembers.length >= project.teamSize) {
      throw badRequest('Cannot accept request because the project team is already full');
    }

    if (!alreadyMember) {
      project.teamMembers = [...currentMembers, joinRequest.student];
      await project.save();
    }

    joinRequest.status = 'accepted';
    await joinRequest.save();

    await notifyUser({
      recipient: joinRequest.student,
      title: 'Join request accepted',
      message: `Your request to join "${project.title}" was accepted! You are now a team member.`,
      type: 'join_request_accepted',
      relatedProject: project._id,
      relatedRequest: joinRequest._id,
    });

    const [populatedRequest, populatedProject] = await Promise.all([
      populateJoinRequest(JoinRequest.findById(joinRequest._id)),
      Project.findById(project._id)
        .populate('owner', PUBLIC_OWNER_FIELDS)
        .populate('teamMembers', PUBLIC_OWNER_FIELDS),
    ]);

    res.json({
      success: true,
      joinRequest: populatedRequest,
      project: populatedProject,
    });
  } catch (err) {
    next(err);
  }
};

// @desc  Reject a join request (project owner only)
// @route PUT /api/join-requests/:id/reject
// @access Private
export const rejectJoinRequest = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      throw notFoundError('Join request not found');
    }

    const joinRequest = await JoinRequest.findById(req.params.id);
    if (!joinRequest) {
      throw notFoundError('Join request not found');
    }

    const project = await Project.findById(joinRequest.project);
    if (!project) {
      throw notFoundError('Project not found');
    }

    if (project.owner.toString() !== req.user._id.toString()) {
      throw forbiddenError('Only the project owner can reject join requests');
    }

    if (joinRequest.status !== 'pending') {
      throw badRequest(`Cannot reject a request that is already ${joinRequest.status}`);
    }

    joinRequest.status = 'rejected';
    await joinRequest.save();

    await notifyUser({
      recipient: joinRequest.student,
      title: 'Join request declined',
      message: `Your request to join "${project.title}" was declined.`,
      type: 'join_request_rejected',
      relatedProject: project._id,
      relatedRequest: joinRequest._id,
    });

    const populatedRequest = await populateJoinRequest(JoinRequest.findById(joinRequest._id));

    res.json({
      success: true,
      joinRequest: populatedRequest,
    });
  } catch (err) {
    next(err);
  }
};
