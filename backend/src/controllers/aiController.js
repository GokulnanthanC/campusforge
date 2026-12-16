import mongoose from 'mongoose';
import Project from '../models/Project.js';
import User from '../models/User.js';
import {
  generateProjectDescription,
  generateProjectIdeas,
  getAiConfig,
  matchTeammates,
  recommendSkills,
  scoreStudentSkillMatch,
} from '../services/aiService.js';
import {
  badRequest,
  forbiddenError,
  normalizeStringList,
  notFoundError,
} from '../utils/validation.js';

const MAX_ITEMS = 15;

const parseInputList = (value, name, details) => {
  if (value === undefined || value === null) return [];
  let items;
  if (typeof value === 'string') {
    items = value.split(',');
  } else if (Array.isArray(value) && value.every((v) => typeof v === 'string')) {
    items = value;
  } else {
    details[name] = `${name} must be an array of strings or comma-separated string`;
    return [];
  }
  const normalized = normalizeStringList(items);
  if (normalized.length > MAX_ITEMS) {
    details[name] = `${name} must have at most ${MAX_ITEMS} items`;
  }
  if (normalized.some((item) => item.length > 50)) {
    details[name] = `${name} items must be at most 50 characters each`;
  }
  return normalized;
};

const toPublicStudent = (userDoc) => {
  const obj = typeof userDoc.toObject === 'function' ? userDoc.toObject() : userDoc;
  return {
    _id: obj._id,
    fullName: obj.fullName,
    collegeName: obj.collegeName,
    department: obj.department,
    yearOfStudy: obj.yearOfStudy,
    skills: obj.skills || [],
    interests: obj.interests || [],
    profilePicture: obj.profilePicture || '',
  };
};

// @desc  Get AI service configuration status (never exposes secrets)
// @route GET /api/ai/status
// @access Private
export const getAiServiceStatus = (req, res) => {
  const config = getAiConfig();
  res.json({
    success: true,
    configured: config.configured,
    paused: config.paused,
    provider: config.provider,
  });
};

// @desc  Generate project ideas from interests and preferred technologies
// @route POST /api/ai/project-ideas
// @access Private
export const postProjectIdeas = async (req, res, next) => {
  try {
    const body = req.body || {};
    const details = {};

    const interests = parseInputList(body.interests, 'interests', details);
    const technologies = parseInputList(body.technologies, 'technologies', details);

    if (interests.length === 0 && technologies.length === 0 && !details.interests && !details.technologies) {
      details.interests = 'Provide at least one interest or preferred technology';
    }

    let count = 3;
    if (body.count !== undefined) {
      const parsed = Number(body.count);
      if (!Number.isInteger(parsed) || parsed < 1 || parsed > 5) {
        details.count = 'count must be a whole number between 1 and 5';
      } else {
        count = parsed;
      }
    }

    if (Object.keys(details).length > 0) {
      throw badRequest('Validation failed', details);
    }

    const ideas = await generateProjectIdeas({ interests, technologies, count });
    res.json({ success: true, ideas });
  } catch (err) {
    next(err);
  }
};

// @desc  Generate a professional project description from title and basic details
// @route POST /api/ai/project-description
// @access Private
export const postProjectDescription = async (req, res, next) => {
  try {
    const body = req.body || {};
    const details = {};

    if (typeof body.title !== 'string' || !body.title.trim()) {
      details.title = 'Project title is required';
    } else if (body.title.trim().length < 3 || body.title.trim().length > 120) {
      details.title = 'Project title must be between 3 and 120 characters';
    }

    let basicDetails = '';
    if (body.details !== undefined && body.details !== null) {
      if (typeof body.details !== 'string') {
        details.details = 'details must be a string';
      } else if (body.details.trim().length > 1000) {
        details.details = 'details must be at most 1000 characters';
      } else {
        basicDetails = body.details.trim();
      }
    }

    let category = '';
    if (body.category !== undefined && body.category !== null) {
      if (typeof body.category !== 'string') {
        details.category = 'category must be a string';
      } else {
        category = body.category.trim().slice(0, 60);
      }
    }

    const requiredSkills = parseInputList(body.requiredSkills, 'requiredSkills', details);
    const techStack = parseInputList(body.techStack, 'techStack', details);

    if (Object.keys(details).length > 0) {
      throw badRequest('Validation failed', details);
    }

    const result = await generateProjectDescription({
      title: body.title.trim(),
      category,
      details: basicDetails,
      requiredSkills,
      techStack,
    });

    res.json({ success: true, ...result });
  } catch (err) {
    next(err);
  }
};

// @desc  Compare project requirements with student skills and recommend missing skills
// @route POST /api/ai/skill-recommendations
// @access Private
export const postSkillRecommendations = async (req, res, next) => {
  try {
    const body = req.body || {};
    const details = {};

    let projectTitle = '';
    let projectDescription = '';
    let projectRequirements = [];

    if (body.projectId !== undefined && body.projectId !== null && body.projectId !== '') {
      if (typeof body.projectId !== 'string' || !mongoose.isValidObjectId(body.projectId)) {
        throw notFoundError('Project not found');
      }
      const project = await Project.findById(body.projectId);
      if (!project) {
        throw notFoundError('Project not found');
      }
      projectTitle = project.title;
      projectDescription = project.description;
      projectRequirements = normalizeStringList([
        ...(project.requiredSkills || []),
        ...(project.techStack || []),
      ]);
    } else {
      if (typeof body.title === 'string' && body.title.trim()) {
        projectTitle = body.title.trim().slice(0, 120);
      } else {
        projectTitle = 'Custom Project';
      }
      if (typeof body.description === 'string') {
        projectDescription = body.description.trim().slice(0, 2000);
      }
      const reqSkills = parseInputList(body.requiredSkills, 'requiredSkills', details);
      const stack = parseInputList(body.techStack, 'techStack', details);
      projectRequirements = normalizeStringList([...reqSkills, ...stack]);
    }

    const studentSkills =
      body.studentSkills !== undefined
        ? parseInputList(body.studentSkills, 'studentSkills', details)
        : normalizeStringList(req.user.skills || []);

    if (projectRequirements.length === 0 && !details.requiredSkills) {
      details.requiredSkills = 'Project must specify required skills or technologies to analyze';
    }

    if (Object.keys(details).length > 0) {
      throw badRequest('Validation failed', details);
    }

    const analysis = await recommendSkills({
      projectTitle,
      projectDescription,
      projectRequirements,
      studentSkills,
    });

    res.json({ success: true, ...analysis });
  } catch (err) {
    next(err);
  }
};

// @desc  Score and recommend teammates for a project (project owner only)
// @route POST /api/ai/teammate-matches
// @access Private
export const postTeammateMatches = async (req, res, next) => {
  try {
    const body = req.body || {};
    const details = {};

    if (typeof body.projectId !== 'string' || !mongoose.isValidObjectId(body.projectId)) {
      throw notFoundError('Project not found');
    }

    const project = await Project.findById(body.projectId);
    if (!project) {
      throw notFoundError('Project not found');
    }

    if (project.owner.toString() !== req.user._id.toString()) {
      throw forbiddenError('Only the project owner can generate teammate matches');
    }

    let limit = 5;
    if (body.limit !== undefined) {
      const parsed = Number(body.limit);
      if (!Number.isInteger(parsed) || parsed < 1 || parsed > 10) {
        details.limit = 'limit must be a whole number between 1 and 10';
      } else {
        limit = parsed;
      }
    }

    const requiredSkills = normalizeStringList([
      ...(project.requiredSkills || []),
      ...(project.techStack || []),
    ]);
    if (requiredSkills.length === 0) {
      details.project = 'Add required skills or technologies to this project before matching teammates';
    }

    if (Object.keys(details).length > 0) {
      throw badRequest('Validation failed', details);
    }

    const excludeIds = [
      project.owner.toString(),
      ...(project.teamMembers || []).map((id) => id.toString()),
    ];

    const candidates = await User.find({
      _id: { $nin: excludeIds },
    }).select('-email -role');

    const scoredCandidates = candidates
      .map((candidate) => {
        const publicStudent = toPublicStudent(candidate);
        const score = scoreStudentSkillMatch(requiredSkills, publicStudent.skills);
        return {
          student: publicStudent,
          ...score,
        };
      })
      .sort((a, b) => {
        if (b.matchScore !== a.matchScore) return b.matchScore - a.matchScore;
        return b.matchedSkills.length - a.matchedSkills.length;
      })
      .slice(0, limit);

    if (scoredCandidates.length === 0) {
      return res.json({
        success: true,
        summary: 'No additional student candidates are available outside your current team.',
        matches: [],
      });
    }

    const result = await matchTeammates({
      project: {
        title: project.title,
        category: project.category,
        requiredSkills: project.requiredSkills,
        techStack: project.techStack,
      },
      scoredCandidates,
    });

    res.json({ success: true, ...result });
  } catch (err) {
    next(err);
  }
};
