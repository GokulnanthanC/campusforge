import { describe, it, before, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { installInMemoryUserDb } from './helpers/inMemoryUserDb.js';
import { installInMemoryProjectDb } from './helpers/inMemoryProjectDb.js';
import { scoreStudentSkillMatch, callLlmJson } from '../src/services/aiService.js';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-used-only-by-the-test-suite-0123456789abcdef';

const TEST_PASSWORD = 'password123';
const ORIGINAL_FETCH = globalThis.fetch;

let app;
let User;
let Project;

let ownerUser;
let ownerToken;
let candidateA;
let candidateB;
let tokenA;

const seedUser = async (overrides = {}) => {
  const user = new User({
    fullName: 'AI Student',
    email: `ai-${Math.random().toString(36).slice(2, 10)}@example.com`,
    password: TEST_PASSWORD,
    collegeName: 'Campus Tech',
    department: 'Computer Science',
    yearOfStudy: 3,
    skills: [],
    ...overrides,
  });
  await user.save();
  return user;
};

const tokenFor = async (user) => {
  const res = await request(app)
    .post('/api/auth/login')
    .send({ email: user.email, password: TEST_PASSWORD })
    .expect(200);
  return res.body.token;
};

const authed = (token) => ({ Authorization: `Bearer ${token}` });

const clearAiEnv = () => {
  delete process.env.AI_ENABLED;
  delete process.env.AI_PROVIDER;
  delete process.env.GEMINI_API_KEY;
  delete process.env.OPENAI_API_KEY;
  delete process.env.AI_TIMEOUT_MS;
};

const mockGeminiJson = (jsonObj) => async (url, init) => ({
  ok: true,
  status: 200,
  json: async () => ({
    candidates: [
      {
        content: {
          parts: [{ text: JSON.stringify(jsonObj) }],
        },
      },
    ],
  }),
  _captured: { url, init },
});

before(async () => {
  clearAiEnv();
  User = (await import('../src/models/User.js')).default;
  Project = (await import('../src/models/Project.js')).default;

  installInMemoryUserDb(User);
  installInMemoryProjectDb(Project, User);
  app = (await import('../src/app.js')).default;

  ownerUser = await seedUser({
    fullName: 'Owner Alice',
    email: 'ai.owner@example.com',
    skills: ['React', 'TypeScript'],
  });
  ownerToken = await tokenFor(ownerUser);

  candidateA = await seedUser({
    fullName: 'Bob FullMatch',
    email: 'ai.bob@example.com',
    skills: ['React', 'Node.js', 'MongoDB'],
  });
  tokenA = await tokenFor(candidateA);

  candidateB = await seedUser({
    fullName: 'Carol Partial',
    email: 'ai.carol@example.com',
    skills: ['Python', 'React'],
  });
});

afterEach(() => {
  globalThis.fetch = ORIGINAL_FETCH;
  clearAiEnv();
});

describe('scoreStudentSkillMatch (transparent deterministic scoring)', () => {
  it('computes case-insensitive skill overlap, matchedSkills, and missingSkills', () => {
    const score = scoreStudentSkillMatch(
      ['React', 'Node.js', 'MongoDB', 'Docker'],
      ['react', 'mongodb', 'Figma']
    );
    assert.equal(score.matchScore, 50);
    assert.deepEqual(score.matchedSkills, ['React', 'MongoDB']);
    assert.deepEqual(score.missingSkills, ['Node.js', 'Docker']);
    assert.equal(score.totalRequired, 4);
  });
});

describe('AI Service Configuration, Error Handling & Timeouts', () => {
  it('returns 503 when no AI API key is configured (no fake AI responses)', async () => {
    const statusRes = await request(app)
      .get('/api/ai/status')
      .set(authed(ownerToken))
      .expect(200);
    assert.equal(statusRes.body.configured, false);
    assert.equal(statusRes.body.provider, null);

    const ideasRes = await request(app)
      .post('/api/ai/project-ideas')
      .set(authed(ownerToken))
      .send({ interests: ['AI'], technologies: ['React'] })
      .expect(503);
    assert.match(ideasRes.body.message, /not configured/i);

    await request(app)
      .post('/api/ai/project-description')
      .set(authed(ownerToken))
      .send({ title: 'Campus Study Matcher' })
      .expect(503);

    // Explicitly paused feature flag overrides configured keys
    process.env.AI_ENABLED = 'false';
    process.env.GEMINI_API_KEY = 'fake-test-gemini-key-1234567890';
    const pausedStatus = await request(app)
      .get('/api/ai/status')
      .set(authed(ownerToken))
      .expect(200);
    assert.equal(pausedStatus.body.configured, false);
    assert.equal(pausedStatus.body.paused, true);

    const pausedIdeas = await request(app)
      .post('/api/ai/project-ideas')
      .set(authed(ownerToken))
      .send({ interests: ['AI'], technologies: ['React'] })
      .expect(503);
    assert.match(pausedIdeas.body.message, /paused/i);
  });

  it('handles timeouts (504), rate limits (429), malformed JSON (502), and OpenAI format', async () => {
    process.env.GEMINI_API_KEY = 'fake-test-gemini-key-1234567890';

    const abortErr = new Error('Aborted');
    abortErr.name = 'AbortError';
    await assert.rejects(
      () =>
        callLlmJson(
          { systemPrompt: 'sys', userPrompt: 'usr' },
          {
            fetchImpl: async () => {
              throw abortErr;
            },
          }
        ),
      (err) => err.statusCode === 504
    );

    await assert.rejects(
      () =>
        callLlmJson(
          { systemPrompt: 'sys', userPrompt: 'usr' },
          { fetchImpl: async () => ({ ok: false, status: 429 }) }
        ),
      (err) => err.statusCode === 429
    );

    await assert.rejects(
      () =>
        callLlmJson(
          { systemPrompt: 'sys', userPrompt: 'usr' },
          {
            fetchImpl: async () => ({
              ok: true,
              status: 200,
              json: async () => ({
                candidates: [{ content: { parts: [{ text: 'not valid json {' }] } }],
              }),
            }),
          }
        ),
      (err) => err.statusCode === 502
    );

    // OpenAI provider support check
    clearAiEnv();
    process.env.OPENAI_API_KEY = 'sk-test-openai-key-1234567890';
    let capturedUrl = '';
    const openAiResult = await callLlmJson(
      { systemPrompt: 'sys', userPrompt: 'usr' },
      {
        fetchImpl: async (url) => {
          capturedUrl = url;
          return {
            ok: true,
            status: 200,
            json: async () => ({
              choices: [{ message: { content: '{"hello":"world"}' } }],
            }),
          };
        },
      }
    );
    assert.match(capturedUrl, /chat\/completions$/);
    assert.deepEqual(openAiResult, { hello: 'world' });
  });
});

describe('AI Endpoints (with mocked external LLM HTTP fetch)', () => {
  let project;

  before(async () => {
    const p = new Project({
      title: 'Campus Study Matcher',
      description: 'Connects students for collaborative coursework.',
      category: 'Web Development',
      requiredSkills: ['React', 'Node.js', 'MongoDB'],
      techStack: ['React', 'Express'],
      teamSize: 4,
      owner: ownerUser._id,
      teamMembers: [ownerUser._id],
    });
    await p.save();
    project = p;
  });

  it('requires authentication on all AI routes', async () => {
    await request(app).get('/api/ai/status').expect(401);
    await request(app).post('/api/ai/project-ideas').send({}).expect(401);
    await request(app).post('/api/ai/project-description').send({}).expect(401);
    await request(app).post('/api/ai/skill-recommendations').send({}).expect(401);
    await request(app).post('/api/ai/teammate-matches').send({}).expect(401);
  });

  it('1. POST /api/ai/project-ideas generates structured project ideas and validates input', async () => {
    process.env.GEMINI_API_KEY = 'fake-test-gemini-key-1234567890';

    await request(app)
      .post('/api/ai/project-ideas')
      .set(authed(ownerToken))
      .send({ interests: [], technologies: [] })
      .expect(400);

    let capturedHeaders;
    globalThis.fetch = async (url, init) => {
      capturedHeaders = init.headers;
      return mockGeminiJson({
        ideas: [
          {
            title: 'AI Lab Partner Finder',
            description: 'Matches lab partners based on schedule and coursework strengths.',
            category: 'Web Development',
            requiredSkills: ['React', 'Node.js'],
            techStack: ['React', 'MongoDB'],
          },
        ],
      })(url, init);
    };

    const res = await request(app)
      .post('/api/ai/project-ideas')
      .set(authed(ownerToken))
      .send({
        interests: ['Education', 'AI'],
        technologies: 'React, Node.js',
        count: 2,
      })
      .expect(200);

    assert.equal(res.body.success, true);
    assert.equal(capturedHeaders['x-goog-api-key'], 'fake-test-gemini-key-1234567890');
    assert.equal(res.body.ideas[0].title, 'AI Lab Partner Finder');
    assert.deepEqual(res.body.ideas[0].requiredSkills, ['React', 'Node.js']);
  });

  it('2. POST /api/ai/project-description generates a project description', async () => {
    process.env.GEMINI_API_KEY = 'fake-test-gemini-key-1234567890';

    await request(app)
      .post('/api/ai/project-description')
      .set(authed(ownerToken))
      .send({ title: 'ab' })
      .expect(400);

    globalThis.fetch = mockGeminiJson({
      description: 'Campus Study Matcher streamlines peer learning across departments.',
      suggestedSkills: ['React', 'UI Design'],
    });

    const res = await request(app)
      .post('/api/ai/project-description')
      .set(authed(ownerToken))
      .send({
        title: 'Campus Study Matcher',
        category: 'Web Development',
        details: 'Match students by classes',
      })
      .expect(200);

    assert.equal(res.body.success, true);
    assert.match(res.body.description, /Campus Study Matcher/);
    assert.deepEqual(res.body.suggestedSkills, ['React', 'UI Design']);
  });

  it('3. POST /api/ai/skill-recommendations compares project requirements with student skills', async () => {
    process.env.GEMINI_API_KEY = 'fake-test-gemini-key-1234567890';

    globalThis.fetch = mockGeminiJson({
      summary: 'You already match React and Express; focus on backend persistence next.',
      missingSkills: [
        { skill: 'Node.js', priority: 'high', reason: 'Needed for REST API routes.' },
        { skill: 'MongoDB', priority: 'high', reason: 'Required for document storage.' },
      ],
      learningPath: ['Learn Express routing', 'Practice Mongoose schemas'],
    });

    // ownerUser has ['React', 'TypeScript']; project requires ['React', 'Node.js', 'MongoDB', 'Express']
    const res = await request(app)
      .post('/api/ai/skill-recommendations')
      .set(authed(ownerToken))
      .send({ projectId: project._id.toString() })
      .expect(200);

    assert.equal(res.body.success, true);
    assert.deepEqual(res.body.matchedSkills, ['React']);
    assert.deepEqual(res.body.missingSkills, ['Node.js', 'MongoDB', 'Express']);
    assert.equal(res.body.matchScore, 25);
    assert.equal(res.body.recommendations.length, 2);
    assert.equal(res.body.learningPath.length, 2);
  });

  it('4. POST /api/ai/teammate-matches scores and recommends students (owner only, no email exposure)', async () => {
    process.env.GEMINI_API_KEY = 'fake-test-gemini-key-1234567890';

    // Non-owner cannot run teammate matching for someone else's project
    await request(app)
      .post('/api/ai/teammate-matches')
      .set(authed(tokenA))
      .send({ projectId: project._id.toString() })
      .expect(403);

    globalThis.fetch = mockGeminiJson({
      summary: 'Bob is the strongest overall stack match.',
      recommendations: [
        {
          studentId: candidateA._id.toString(),
          fitReason: 'Covers React, Node.js, and MongoDB.',
          suggestedRole: 'Full-Stack Developer',
        },
        {
          studentId: candidateB._id.toString(),
          fitReason: 'Strong React frontend skills.',
          suggestedRole: 'Frontend Developer',
        },
      ],
    });

    const res = await request(app)
      .post('/api/ai/teammate-matches')
      .set(authed(ownerToken))
      .send({ projectId: project._id.toString(), limit: 5 })
      .expect(200);

    assert.equal(res.body.success, true);
    assert.equal(res.body.matches.length, 2);
    // Ranked by deterministic score descending: Bob (75% of React,Node.js,MongoDB,Express) > Carol (25%)
    assert.equal(res.body.matches[0].student.fullName, 'Bob FullMatch');
    assert.equal(res.body.matches[0].matchScore, 75);
    assert.equal(res.body.matches[0].suggestedRole, 'Full-Stack Developer');
    assert.equal(res.body.matches[1].student.fullName, 'Carol Partial');
    assert.equal(res.body.matches[1].matchScore, 25);

    for (const match of res.body.matches) {
      assert.ok(!('email' in match.student));
      assert.ok(!('role' in match.student));
      assert.ok(!('password' in match.student));
    }
  });
});
