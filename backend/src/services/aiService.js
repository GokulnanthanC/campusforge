import { normalizeStringList } from '../utils/validation.js';

const PLACEHOLDER_KEYS = new Set([
  'your-api-key',
  'your-gemini-api-key',
  'your-openai-api-key',
  'change-me',
  'changeme',
  'test-key',
]);

const DEFAULT_TIMEOUT_MS = 15000;
const MIN_TIMEOUT_MS = 2000;
const MAX_TIMEOUT_MS = 60000;

const aiError = (statusCode, message, code) => {
  const err = new Error(message);
  err.statusCode = statusCode;
  if (code) err.code = code;
  return err;
};

const isUsableKey = (value) => {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (trimmed.length < 10) return false;
  if (PLACEHOLDER_KEYS.has(trimmed.toLowerCase())) return false;
  return true;
};

/**
 * Resolve configured AI provider and credentials from backend environment variables.
 * Never returns or logs raw API keys.
 */
export const getAiConfig = () => {
  const paused = process.env.AI_ENABLED?.trim().toLowerCase() === 'false';
  const explicitProvider = process.env.AI_PROVIDER?.trim().toLowerCase();
  const hasGemini = isUsableKey(process.env.GEMINI_API_KEY);
  const hasOpenAi = isUsableKey(process.env.OPENAI_API_KEY);

  let provider = null;
  if (!paused) {
    if (explicitProvider === 'gemini' && hasGemini) provider = 'gemini';
    else if (explicitProvider === 'openai' && hasOpenAi) provider = 'openai';
    else if (!explicitProvider) {
      if (hasGemini) provider = 'gemini';
      else if (hasOpenAi) provider = 'openai';
    }
  }

  const rawTimeout = Number(process.env.AI_TIMEOUT_MS);
  const timeoutMs = Number.isFinite(rawTimeout)
    ? Math.min(MAX_TIMEOUT_MS, Math.max(MIN_TIMEOUT_MS, rawTimeout))
    : DEFAULT_TIMEOUT_MS;

  return {
    configured: Boolean(provider),
    paused,
    provider,
    timeoutMs,
    geminiModel: process.env.GEMINI_MODEL?.trim() || 'gemini-2.5-flash',
    openaiModel: process.env.OPENAI_MODEL?.trim() || 'gpt-4o-mini',
    openaiBaseUrl: (process.env.OPENAI_BASE_URL?.trim() || 'https://api.openai.com/v1').replace(/\/+$/, ''),
  };
};

const stripCodeFences = (text) =>
  String(text || '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

const parseJsonContent = (rawText) => {
  try {
    return JSON.parse(stripCodeFences(rawText));
  } catch {
    throw aiError(502, 'AI provider returned an unexpected response format.', 'AI_BAD_RESPONSE');
  }
};

/**
 * Execute a structured JSON prompt against the configured external LLM provider.
 * Throws 503 if no credentials are configured — never returns fake responses.
 */
export const callLlmJson = async (
  { systemPrompt, userPrompt },
  { fetchImpl = globalThis.fetch } = {}
) => {
  const config = getAiConfig();
  if (config.paused) {
    throw aiError(
      503,
      'AI features are currently paused.',
      'AI_PAUSED'
    );
  }
  if (!config.configured) {
    throw aiError(
      503,
      'AI service is not configured. Set GEMINI_API_KEY or OPENAI_API_KEY in backend/.env.',
      'AI_NOT_CONFIGURED'
    );
  }

  if (typeof fetchImpl !== 'function') {
    throw aiError(500, 'Fetch API is unavailable in this Node runtime.');
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.timeoutMs);

  try {
    let response;
    if (config.provider === 'gemini') {
      const apiKey = process.env.GEMINI_API_KEY.trim();
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        config.geminiModel
      )}:generateContent`;
      response = await fetchImpl(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        signal: controller.signal,
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
          generationConfig: {
            temperature: 0.4,
            responseMimeType: 'application/json',
          },
        }),
      });
    } else {
      const apiKey = process.env.OPENAI_API_KEY.trim();
      const url = `${config.openaiBaseUrl}/chat/completions`;
      response = await fetchImpl(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        signal: controller.signal,
        body: JSON.stringify({
          model: config.openaiModel,
          temperature: 0.4,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
        }),
      });
    }

    if (!response.ok) {
      if (response.status === 429) {
        throw aiError(429, 'AI provider rate limit reached. Please try again shortly.', 'AI_RATE_LIMIT');
      }
      if (response.status === 401 || response.status === 403) {
        throw aiError(
          502,
          'AI provider authentication failed. Check server API credentials.',
          'AI_AUTH_ERROR'
        );
      }
      throw aiError(502, 'AI provider returned an error. Please try again later.', 'AI_UPSTREAM_ERROR');
    }

    const payload = await response.json();
    const rawText =
      config.provider === 'gemini'
        ? payload?.candidates?.[0]?.content?.parts?.[0]?.text
        : payload?.choices?.[0]?.message?.content;

    if (typeof rawText !== 'string' || !rawText.trim()) {
      throw aiError(502, 'AI provider returned an empty response.', 'AI_EMPTY_RESPONSE');
    }

    return parseJsonContent(rawText);
  } catch (err) {
    if (err.name === 'AbortError') {
      throw aiError(504, 'AI request timed out. Please try again.', 'AI_TIMEOUT');
    }
    if (err.statusCode) throw err;
    throw aiError(502, 'Unable to reach the AI provider. Please try again later.', 'AI_NETWORK_ERROR');
  } finally {
    clearTimeout(timer);
  }
};

/**
 * Deterministic, transparent skill-match scoring between a project's required
 * skills and a student's skills. Returns score (0-100), matchedSkills, and
 * missingSkills.
 */
export const scoreStudentSkillMatch = (requiredSkills = [], studentSkills = []) => {
  const normalizedReq = normalizeStringList(requiredSkills);
  const studentMap = new Map();
  for (const skill of normalizeStringList(studentSkills)) {
    studentMap.set(skill.toLowerCase(), skill);
  }

  if (normalizedReq.length === 0) {
    return {
      matchScore: 0,
      matchedSkills: [],
      missingSkills: [],
      totalRequired: 0,
    };
  }

  const matchedSkills = [];
  const missingSkills = [];

  for (const reqSkill of normalizedReq) {
    const key = reqSkill.toLowerCase();
    if (studentMap.has(key)) {
      matchedSkills.push(reqSkill);
    } else {
      missingSkills.push(reqSkill);
    }
  }

  const matchScore = Math.round((matchedSkills.length / normalizedReq.length) * 100);
  return {
    matchScore,
    matchedSkills,
    missingSkills,
    totalRequired: normalizedReq.length,
  };
};

export const generateProjectIdeas = async (
  { interests = [], technologies = [], count = 3 },
  options = {}
) => {
  const systemPrompt =
    'You are a university software & engineering project advisor for CampusForge. ' +
    'Return ONLY valid JSON with shape: { "ideas": [{ "title": string, "description": string, "category": string, "requiredSkills": string[], "techStack": string[] }] }.';

  const userPrompt = JSON.stringify({
    task: `Generate ${count} realistic, student-friendly collaborative project ideas.`,
    studentInterests: interests,
    preferredTechnologies: technologies,
    constraints: {
      titleMaxChars: 100,
      descriptionMinChars: 80,
      descriptionMaxChars: 450,
      maxSkillsPerIdea: 6,
      maxTechPerIdea: 6,
    },
  });

  const data = await callLlmJson({ systemPrompt, userPrompt }, options);
  if (!Array.isArray(data?.ideas) || data.ideas.length === 0) {
    throw aiError(502, 'AI provider returned an unexpected response format.', 'AI_BAD_RESPONSE');
  }

  return data.ideas.slice(0, count).map((idea) => ({
    title: typeof idea.title === 'string' ? idea.title.trim().slice(0, 120) : 'Untitled Project Idea',
    description: typeof idea.description === 'string' ? idea.description.trim().slice(0, 2000) : '',
    category: typeof idea.category === 'string' && idea.category.trim() ? idea.category.trim().slice(0, 60) : 'Web Development',
    requiredSkills: Array.isArray(idea.requiredSkills)
      ? normalizeStringList(idea.requiredSkills.filter((s) => typeof s === 'string')).slice(0, 10)
      : [],
    techStack: Array.isArray(idea.techStack)
      ? normalizeStringList(idea.techStack.filter((s) => typeof s === 'string')).slice(0, 10)
      : [],
  }));
};

export const generateProjectDescription = async (
  { title, category = '', details = '', requiredSkills = [], techStack = [] },
  options = {}
) => {
  const systemPrompt =
    'You are a technical writer helping university students pitch collaborative projects on CampusForge. ' +
    'Return ONLY valid JSON with shape: { "description": string, "suggestedSkills": string[] }.';

  const userPrompt = JSON.stringify({
    task: 'Write a clear, professional, motivating 1-2 paragraph project description for student collaborators.',
    title,
    category,
    basicDetails: details,
    requiredSkills,
    techStack,
    constraints: {
      maxChars: 1500,
      tone: 'professional, concise, collaborative',
    },
  });

  const data = await callLlmJson({ systemPrompt, userPrompt }, options);
  if (typeof data?.description !== 'string' || !data.description.trim()) {
    throw aiError(502, 'AI provider returned an unexpected response format.', 'AI_BAD_RESPONSE');
  }

  return {
    description: data.description.trim().slice(0, 2000),
    suggestedSkills: Array.isArray(data.suggestedSkills)
      ? normalizeStringList(data.suggestedSkills.filter((s) => typeof s === 'string')).slice(0, 10)
      : [],
  };
};

export const recommendSkills = async (
  { projectTitle, projectDescription = '', projectRequirements = [], studentSkills = [] },
  options = {}
) => {
  const overlap = scoreStudentSkillMatch(projectRequirements, studentSkills);

  const systemPrompt =
    'You are a university technical mentor on CampusForge. ' +
    'Compare project requirements with the student current skills and recommend missing skills to learn. ' +
    'Return ONLY valid JSON with shape: { "summary": string, "missingSkills": [{ "skill": string, "priority": "high"|"medium"|"low", "reason": string }], "learningPath": string[] }.';

  const userPrompt = JSON.stringify({
    projectTitle,
    projectDescription,
    projectRequirements,
    studentCurrentSkills: studentSkills,
    deterministicOverlap: overlap,
  });

  const data = await callLlmJson({ systemPrompt, userPrompt }, options);
  if (typeof data?.summary !== 'string' || !Array.isArray(data?.missingSkills)) {
    throw aiError(502, 'AI provider returned an unexpected response format.', 'AI_BAD_RESPONSE');
  }

  const recommendations = data.missingSkills
    .filter((item) => item && typeof item.skill === 'string' && item.skill.trim())
    .slice(0, 10)
    .map((item) => ({
      skill: item.skill.trim(),
      priority: ['high', 'medium', 'low'].includes(item.priority) ? item.priority : 'medium',
      reason: typeof item.reason === 'string' ? item.reason.trim() : '',
    }));

  return {
    matchScore: overlap.matchScore,
    matchedSkills: overlap.matchedSkills,
    missingSkills: overlap.missingSkills,
    summary: data.summary.trim(),
    recommendations,
    learningPath: Array.isArray(data.learningPath)
      ? data.learningPath.filter((s) => typeof s === 'string' && s.trim()).slice(0, 6)
      : [],
  };
};

export const matchTeammates = async (
  { project, scoredCandidates },
  options = {}
) => {
  const systemPrompt =
    'You are a team-building advisor on CampusForge. Given a project and pre-scored student candidates, ' +
    'explain why the top candidates fit the project and suggest a role for each. ' +
    'Do NOT alter the numeric matchScore. ' +
    'Return ONLY valid JSON with shape: { "summary": string, "recommendations": [{ "studentId": string, "fitReason": string, "suggestedRole": string }] }.';

  const compactCandidates = scoredCandidates.map((c) => ({
    studentId: c.student._id.toString(),
    fullName: c.student.fullName,
    department: c.student.department,
    yearOfStudy: c.student.yearOfStudy,
    skills: c.student.skills,
    matchScore: c.matchScore,
    matchedSkills: c.matchedSkills,
    missingSkills: c.missingSkills,
  }));

  const userPrompt = JSON.stringify({
    project: {
      title: project.title,
      category: project.category,
      requiredSkills: project.requiredSkills,
      techStack: project.techStack,
    },
    candidates: compactCandidates,
  });

  const data = await callLlmJson({ systemPrompt, userPrompt }, options);
  if (typeof data?.summary !== 'string' || !Array.isArray(data?.recommendations)) {
    throw aiError(502, 'AI provider returned an unexpected response format.', 'AI_BAD_RESPONSE');
  }

  const aiById = new Map();
  for (const rec of data.recommendations) {
    if (rec && typeof rec.studentId === 'string') {
      aiById.set(rec.studentId, {
        fitReason: typeof rec.fitReason === 'string' ? rec.fitReason.trim() : '',
        suggestedRole: typeof rec.suggestedRole === 'string' ? rec.suggestedRole.trim() : '',
      });
    }
  }

  return {
    summary: data.summary.trim(),
    matches: scoredCandidates.map((entry) => {
      const id = entry.student._id.toString();
      const insight = aiById.get(id) || { fitReason: '', suggestedRole: '' };
      return {
        student: entry.student,
        matchScore: entry.matchScore,
        matchedSkills: entry.matchedSkills,
        missingSkills: entry.missingSkills,
        fitReason: insight.fitReason,
        suggestedRole: insight.suggestedRole,
      };
    }),
  };
};
