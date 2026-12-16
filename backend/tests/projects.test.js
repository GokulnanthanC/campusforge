import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { installInMemoryUserDb } from './helpers/inMemoryUserDb.js';
import { installInMemoryProjectDb } from './helpers/inMemoryProjectDb.js';
import { installInMemoryJoinRequestDb } from './helpers/inMemoryJoinRequestDb.js';
import { installInMemoryTaskDb } from './helpers/inMemoryTaskDb.js';
import { installInMemoryNotificationDb } from './helpers/inMemoryNotificationDb.js';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-used-only-by-the-test-suite-0123456789abcdef';

const TEST_PASSWORD = 'password123';

let app;
let User;
let Project;
let ownerUser;
let ownerToken;
let otherUser;
let otherToken;

const seedUser = async (overrides = {}) => {
  const user = new User({
    fullName: 'Test Student',
    email: `student-${Math.random().toString(36).slice(2, 10)}@example.com`,
    password: TEST_PASSWORD,
    collegeName: 'Campus Tech',
    department: 'Computer Science',
    yearOfStudy: 3,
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

const validProjectPayload = (overrides = {}) => ({
  title: 'Campus Study Matcher',
  description: 'A platform that connects students for course study groups and hackathon teams.',
  category: 'Web Development',
  requiredSkills: ['React', 'UI Design'],
  techStack: ['React', 'Node.js', 'MongoDB'],
  teamSize: 4,
  status: 'open',
  deadline: '2027-05-01',
  ...overrides,
});

before(async () => {
  User = (await import('../src/models/User.js')).default;
  Project = (await import('../src/models/Project.js')).default;
  const JoinRequest = (await import('../src/models/JoinRequest.js')).default;
  const Task = (await import('../src/models/Task.js')).default;
  const Notification = (await import('../src/models/Notification.js')).default;
  installInMemoryUserDb(User);
  installInMemoryProjectDb(Project, User);
  installInMemoryJoinRequestDb(JoinRequest, Project, User);
  installInMemoryTaskDb(Task, User);
  installInMemoryNotificationDb(Notification, Project);
  app = (await import('../src/app.js')).default;

  ownerUser = await seedUser({
    fullName: 'Alice Owner',
    email: 'alice.owner@example.com',
  });
  ownerToken = await tokenFor(ownerUser);

  otherUser = await seedUser({
    fullName: 'Bob Collaborator',
    email: 'bob.other@example.com',
  });
  otherToken = await tokenFor(otherUser);
});

describe('POST /api/projects', () => {
  it('requires authentication', async () => {
    await request(app).post('/api/projects').send(validProjectPayload()).expect(401);
  });

  it('creates a project with owner and initial teamMembers derived from JWT', async () => {
    const res = await request(app)
      .post('/api/projects')
      .set(authed(ownerToken))
      .send({
        ...validProjectPayload({
          requiredSkills: [' React ', 'UI Design', 'react', ''],
          techStack: [' Node.js ', 'MongoDB', 'node.js'],
        }),
        // Spoof attempt must be ignored
        owner: otherUser._id.toString(),
        teamMembers: [otherUser._id.toString()],
      })
      .expect(201);

    assert.equal(res.body.success, true);
    const project = res.body.project;
    assert.equal(project.title, 'Campus Study Matcher');
    assert.equal(project.category, 'Web Development');
    assert.deepEqual(project.requiredSkills, ['React', 'UI Design']);
    assert.deepEqual(project.techStack, ['Node.js', 'MongoDB']);
    assert.equal(project.teamSize, 4);
    assert.equal(project.status, 'open');
    assert.ok(project.createdAt);
    assert.ok(project.deadline);

    // Owner is populated without email/role/password
    assert.equal(project.owner._id, ownerUser._id.toString());
    assert.equal(project.owner.fullName, 'Alice Owner');
    assert.ok(!('email' in project.owner));
    assert.ok(!('password' in project.owner));

    // Team members initialized to creator only
    assert.equal(project.teamMembers.length, 1);
    assert.equal(project.teamMembers[0]._id, ownerUser._id.toString());
  });

  it('rejects invalid payloads with 400 and per-field details', async () => {
    const cases = [
      [{ ...validProjectPayload(), title: '' }, 'title'],
      [{ ...validProjectPayload(), title: 'ab' }, 'title'],
      [{ ...validProjectPayload(), title: 'x'.repeat(121) }, 'title'],
      [{ ...validProjectPayload(), description: 'short' }, 'description'],
      [{ ...validProjectPayload(), category: '' }, 'category'],
      [{ ...validProjectPayload(), teamSize: 0 }, 'teamSize'],
      [{ ...validProjectPayload(), teamSize: 21 }, 'teamSize'],
      [{ ...validProjectPayload(), teamSize: 2.5 }, 'teamSize'],
      [{ ...validProjectPayload(), status: 'unknown_status' }, 'status'],
      [{ ...validProjectPayload(), deadline: 'not-a-date' }, 'deadline'],
      [{ ...validProjectPayload(), techStack: 'React' }, 'techStack'],
      [{ ...validProjectPayload(), requiredSkills: ['x'.repeat(51)] }, 'requiredSkills'],
    ];

    for (const [payload, field] of cases) {
      const res = await request(app)
        .post('/api/projects')
        .set(authed(ownerToken))
        .send(payload);
      assert.equal(res.status, 400, `expected 400 for ${field}`);
      assert.ok(field in (res.body.details || {}), `expected details.${field}`);
    }
  });
});

describe('GET /api/projects (browse, search, filter, sort, pagination)', () => {
  before(async () => {
    // Seed a varied set of projects with distinct timestamps/deadlines
    const items = [
      {
        title: 'Alpha AI Tutor',
        description: 'Personalized AI flashcard and quiz assistant for STEM courses.',
        category: 'AI / ML',
        requiredSkills: ['Python', 'Machine Learning'],
        techStack: ['Python', 'FastAPI', 'React'],
        teamSize: 5,
        status: 'open',
        deadline: new Date('2027-02-01T00:00:00Z'),
        owner: ownerUser._id,
        teamMembers: [ownerUser._id],
        createdAt: new Date('2026-01-01T10:00:00Z'),
      },
      {
        title: 'Beta Smart Campus Map',
        description: 'Interactive 3D campus navigation app with accessibility routes.',
        category: 'Mobile App',
        requiredSkills: ['Flutter', 'UI Design'],
        techStack: ['Flutter', 'Firebase'],
        teamSize: 3,
        status: 'in_progress',
        deadline: new Date('2027-01-15T00:00:00Z'),
        owner: otherUser._id,
        teamMembers: [otherUser._id],
        createdAt: new Date('2026-01-02T10:00:00Z'),
      },
      {
        title: 'Gamma IoT Energy Monitor',
        description: 'Track dorm electricity usage with ESP32 sensors and live charts.',
        category: 'IoT & Hardware',
        requiredSkills: ['Embedded C', 'React'],
        techStack: ['React', 'Node.js', 'MQTT'],
        teamSize: 6,
        status: 'completed',
        deadline: new Date('2027-03-10T00:00:00Z'),
        owner: otherUser._id,
        teamMembers: [otherUser._id],
        createdAt: new Date('2026-01-03T10:00:00Z'),
      },
    ];

    for (const item of items) {
      const p = new Project(item);
      await p.save();
    }
  });

  it('requires authentication', async () => {
    await request(app).get('/api/projects').expect(401);
  });

  it('lists projects with populated owner and pagination metadata', async () => {
    const res = await request(app)
      .get('/api/projects')
      .set(authed(ownerToken))
      .expect(200);

    assert.equal(res.body.success, true);
    assert.ok(Array.isArray(res.body.projects));
    assert.ok(res.body.projects.length >= 4);
    assert.ok(res.body.pagination.total >= 4);
    for (const p of res.body.projects) {
      assert.ok(p.owner?.fullName);
      assert.ok(!('email' in p.owner));
    }
  });

  it('searches projects by title (case-insensitive, regex-safe)', async () => {
    const res = await request(app)
      .get('/api/projects?search=alpha%20ai')
      .set(authed(ownerToken))
      .expect(200);
    assert.deepEqual(
      res.body.projects.map((p) => p.title),
      ['Alpha AI Tutor']
    );

    const regexAttempt = await request(app)
      .get('/api/projects?search=.*')
      .set(authed(ownerToken))
      .expect(200);
    assert.equal(regexAttempt.body.pagination.total, 0);
  });

  it('filters by category, technology, status, and owner=me', async () => {
    const byCat = await request(app)
      .get('/api/projects?category=Mobile%20App')
      .set(authed(ownerToken))
      .expect(200);
    assert.deepEqual(
      byCat.body.projects.map((p) => p.title),
      ['Beta Smart Campus Map']
    );

    const byTech = await request(app)
      .get('/api/projects?technology=react,node.js')
      .set(authed(ownerToken))
      .expect(200);
    assert.deepEqual(
      byTech.body.projects.map((p) => p.title),
      ['Gamma IoT Energy Monitor']
    );

    const byStatus = await request(app)
      .get('/api/projects?status=completed')
      .set(authed(ownerToken))
      .expect(200);
    assert.deepEqual(
      byStatus.body.projects.map((p) => p.title),
      ['Gamma IoT Energy Monitor']
    );

    const mine = await request(app)
      .get('/api/projects?owner=me')
      .set(authed(otherToken))
      .expect(200);
    assert.deepEqual(
      new Set(mine.body.projects.map((p) => p.title)),
      new Set(['Beta Smart Campus Map', 'Gamma IoT Energy Monitor'])
    );
  });

  it('sorts by title, deadline, team_size, oldest, and newest', async () => {
    const titleAsc = await request(app)
      .get('/api/projects?sort=title_asc')
      .set(authed(ownerToken))
      .expect(200);
    const titles = titleAsc.body.projects.map((p) => p.title);
    assert.deepEqual(titles, [...titles].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)));

    const bySize = await request(app)
      .get('/api/projects?sort=team_size')
      .set(authed(ownerToken))
      .expect(200);
    assert.equal(bySize.body.projects[0].teamSize, 6);

    const byDeadline = await request(app)
      .get('/api/projects?sort=deadline')
      .set(authed(ownerToken))
      .expect(200);
    assert.equal(byDeadline.body.projects[0].title, 'Beta Smart Campus Map');

    const badSort = await request(app)
      .get('/api/projects?sort=invalid')
      .set(authed(ownerToken));
    assert.equal(badSort.status, 400);
    assert.ok('sort' in (badSort.body.details || {}));
  });

  it('paginates cleanly and rejects NoSQL operator injection', async () => {
    const p1 = await request(app)
      .get('/api/projects?limit=2&page=1')
      .set(authed(ownerToken))
      .expect(200);
    const p2 = await request(app)
      .get('/api/projects?limit=2&page=2')
      .set(authed(ownerToken))
      .expect(200);

    assert.equal(p1.body.projects.length, 2);
    assert.equal(p1.body.pagination.hasNextPage, true);
    assert.equal(p1.body.pagination.hasPrevPage, false);
    assert.equal(p2.body.pagination.hasPrevPage, true);

    const p1Ids = new Set(p1.body.projects.map((p) => p._id));
    for (const p of p2.body.projects) {
      assert.ok(!p1Ids.has(p._id), 'pages must be disjoint');
    }

    const inj = await request(app)
      .get('/api/projects?teamSize[$gt]=0')
      .set(authed(ownerToken));
    assert.equal(inj.status, 400);
  });
});

describe('GET /api/projects/:id, PUT /api/projects/:id, DELETE /api/projects/:id', () => {
  let ownedProjectId;

  before(async () => {
    const created = await request(app)
      .post('/api/projects')
      .set(authed(ownerToken))
      .send(validProjectPayload({ title: 'Owned CRUD Target' }))
      .expect(201);
    ownedProjectId = created.body.project._id;
  });

  it('fetches project details by id and returns 404 for unknown/malformed ids', async () => {
    const res = await request(app)
      .get(`/api/projects/${ownedProjectId}`)
      .set(authed(otherToken))
      .expect(200);
    assert.equal(res.body.project.title, 'Owned CRUD Target');
    assert.equal(res.body.project.owner._id, ownerUser._id.toString());

    await request(app)
      .get('/api/projects/63b8cd000000000000000099')
      .set(authed(ownerToken))
      .expect(404);
    await request(app)
      .get('/api/projects/not-a-valid-id')
      .set(authed(ownerToken))
      .expect(404);
  });

  it('prevents non-owners from editing a project (403)', async () => {
    const res = await request(app)
      .put(`/api/projects/${ownedProjectId}`)
      .set(authed(otherToken))
      .send({ title: 'Hijacked Title' })
      .expect(403);

    assert.equal(res.body.success, false);
    const check = await request(app)
      .get(`/api/projects/${ownedProjectId}`)
      .set(authed(ownerToken))
      .expect(200);
    assert.equal(check.body.project.title, 'Owned CRUD Target');
  });

  it('allows the owner to update their project and ignores protected fields', async () => {
    const res = await request(app)
      .put(`/api/projects/${ownedProjectId}`)
      .set(authed(ownerToken))
      .send({
        title: 'Updated CRUD Target',
        status: 'in_progress',
        teamSize: 6,
        techStack: ['TypeScript', 'Next.js'],
        requiredSkills: ['TypeScript', 'Testing'],
        deadline: null,
        owner: otherUser._id.toString(),
      })
      .expect(200);

    assert.equal(res.body.project.title, 'Updated CRUD Target');
    assert.equal(res.body.project.status, 'in_progress');
    assert.equal(res.body.project.teamSize, 6);
    assert.deepEqual(res.body.project.techStack, ['TypeScript', 'Next.js']);
    assert.deepEqual(res.body.project.requiredSkills, ['TypeScript', 'Testing']);
    assert.equal(res.body.project.deadline, null);
    assert.equal(res.body.project.owner._id, ownerUser._id.toString());
  });

  it('rejects empty PUT updates with 400', async () => {
    await request(app)
      .put(`/api/projects/${ownedProjectId}`)
      .set(authed(ownerToken))
      .send({})
      .expect(400);
  });

  it('prevents non-owners from deleting a project (403)', async () => {
    await request(app)
      .delete(`/api/projects/${ownedProjectId}`)
      .set(authed(otherToken))
      .expect(403);

    await request(app)
      .get(`/api/projects/${ownedProjectId}`)
      .set(authed(ownerToken))
      .expect(200);
  });

  it('allows the owner to delete their project and returns 404 thereafter', async () => {
    const del = await request(app)
      .delete(`/api/projects/${ownedProjectId}`)
      .set(authed(ownerToken))
      .expect(200);
    assert.equal(del.body.success, true);

    await request(app)
      .get(`/api/projects/${ownedProjectId}`)
      .set(authed(ownerToken))
      .expect(404);
  });
});
