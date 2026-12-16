import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { installInMemoryUserDb } from './helpers/inMemoryUserDb.js';
import { installInMemoryProjectDb } from './helpers/inMemoryProjectDb.js';
import { installInMemoryJoinRequestDb } from './helpers/inMemoryJoinRequestDb.js';
import { installInMemoryNotificationDb } from './helpers/inMemoryNotificationDb.js';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-used-only-by-the-test-suite-0123456789abcdef';

const TEST_PASSWORD = 'password123';

let app;
let User;
let Project;
let JoinRequest;

let ownerUser;
let ownerToken;
let studentA;
let tokenA;
let studentB;
let tokenB;
let outsider;
let outsiderToken;

const seedUser = async (overrides = {}) => {
  const user = new User({
    fullName: 'Seed Student',
    email: `join-${Math.random().toString(36).slice(2, 10)}@example.com`,
    password: TEST_PASSWORD,
    collegeName: 'Campus Tech',
    department: 'Computer Science',
    yearOfStudy: 3,
    skills: ['React', 'Node.js'],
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

const createProject = async (token, overrides = {}) => {
  const res = await request(app)
    .post('/api/projects')
    .set(authed(token))
    .send({
      title: 'Campus Collaboration Platform',
      description: 'Building a collaborative project board for campus teams.',
      category: 'Web Development',
      requiredSkills: ['React', 'Node.js'],
      techStack: ['React', 'Express', 'MongoDB'],
      teamSize: 2,
      status: 'open',
      ...overrides,
    })
    .expect(201);
  return res.body.project;
};

before(async () => {
  User = (await import('../src/models/User.js')).default;
  Project = (await import('../src/models/Project.js')).default;
  JoinRequest = (await import('../src/models/JoinRequest.js')).default;
  const Notification = (await import('../src/models/Notification.js')).default;

  installInMemoryUserDb(User);
  installInMemoryProjectDb(Project, User);
  installInMemoryJoinRequestDb(JoinRequest, Project, User);
  installInMemoryNotificationDb(Notification, Project);
  app = (await import('../src/app.js')).default;

  ownerUser = await seedUser({ fullName: 'Owner Alice', email: 'owner.alice@example.com' });
  ownerToken = await tokenFor(ownerUser);

  studentA = await seedUser({ fullName: 'Student A', email: 'student.a@example.com' });
  tokenA = await tokenFor(studentA);

  studentB = await seedUser({ fullName: 'Student B', email: 'student.b@example.com' });
  tokenB = await tokenFor(studentB);

  outsider = await seedUser({ fullName: 'Outsider Eve', email: 'outsider.eve@example.com' });
  outsiderToken = await tokenFor(outsider);
});

describe('Join Request Workflow', () => {
  let project;
  let requestAId;
  let requestBId;

  before(async () => {
    project = await createProject(ownerToken, {
      title: 'Full Workflow Project',
      teamSize: 2, // 1 owner + 1 open slot
    });
  });

  it('requires authentication on all join-request endpoints', async () => {
    await request(app).post(`/api/projects/${project._id}/join`).send({ message: 'Hi' }).expect(401);
    await request(app).get('/api/join-requests/my').expect(401);
    await request(app).get(`/api/projects/${project._id}/requests`).expect(401);
    await request(app).put('/api/join-requests/63b8cd000000000000000001/accept').expect(401);
    await request(app).put('/api/join-requests/63b8cd000000000000000001/reject').expect(401);
  });

  it('prevents project owners from requesting to join their own project', async () => {
    const res = await request(app)
      .post(`/api/projects/${project._id}/join`)
      .set(authed(ownerToken))
      .send({ message: 'Let me join my own project' })
      .expect(400);

    assert.equal(res.body.success, false);
    assert.match(res.body.message, /own project/i);
  });

  it('allows students to send a join request with a message', async () => {
    const resA = await request(app)
      .post(`/api/projects/${project._id}/join`)
      .set(authed(tokenA))
      .send({ message: '  I build React UIs and would love to help!  ' })
      .expect(201);

    assert.equal(resA.body.success, true);
    assert.equal(resA.body.joinRequest.status, 'pending');
    assert.equal(resA.body.joinRequest.message, 'I build React UIs and would love to help!');
    assert.equal(resA.body.joinRequest.student._id, studentA._id.toString());
    assert.equal(resA.body.joinRequest.project._id, project._id);
    assert.ok(resA.body.joinRequest.requestedAt);
    assert.ok(!('email' in resA.body.joinRequest.student));
    requestAId = resA.body.joinRequest._id;

    const resB = await request(app)
      .post(`/api/projects/${project._id}/join`)
      .set(authed(tokenB))
      .send({ message: 'Backend developer interested in APIs.' })
      .expect(201);
    requestBId = resB.body.joinRequest._id;
  });

  it('prevents duplicate join requests from the same student', async () => {
    const dup = await request(app)
      .post(`/api/projects/${project._id}/join`)
      .set(authed(tokenA))
      .send({ message: 'Trying again' })
      .expect(409);

    assert.equal(dup.body.success, false);
    assert.match(dup.body.message, /already requested/i);
  });

  it('rejects overly long or invalid join messages with 400', async () => {
    const res = await request(app)
      .post(`/api/projects/${project._id}/join`)
      .set(authed(outsiderToken))
      .send({ message: 'x'.repeat(501) })
      .expect(400);
    assert.ok('message' in (res.body.details || {}));
  });

  it('returns the student own join requests via GET /api/join-requests/my', async () => {
    const res = await request(app)
      .get('/api/join-requests/my')
      .set(authed(tokenA))
      .expect(200);

    assert.equal(res.body.success, true);
    assert.equal(res.body.joinRequests.length, 1);
    assert.equal(res.body.joinRequests[0].status, 'pending');
    assert.equal(res.body.joinRequests[0].project.title, 'Full Workflow Project');
    assert.equal(res.body.joinRequests[0].project.owner.fullName, 'Owner Alice');
    assert.ok(!('email' in res.body.joinRequests[0].project.owner));

    const acceptedFilter = await request(app)
      .get('/api/join-requests/my?status=accepted')
      .set(authed(tokenA))
      .expect(200);
    assert.equal(acceptedFilter.body.joinRequests.length, 0);
  });

  it('prevents non-owners from viewing incoming project requests (403)', async () => {
    await request(app)
      .get(`/api/projects/${project._id}/requests`)
      .set(authed(outsiderToken))
      .expect(403);
    await request(app)
      .get(`/api/projects/${project._id}/requests`)
      .set(authed(tokenA))
      .expect(403);
  });

  it('allows project owner to view incoming requests', async () => {
    const res = await request(app)
      .get(`/api/projects/${project._id}/requests`)
      .set(authed(ownerToken))
      .expect(200);

    assert.equal(res.body.success, true);
    assert.equal(res.body.joinRequests.length, 2);
    assert.equal(res.body.project._id, project._id);
  });

  it('prevents unauthorized users from accepting or rejecting requests (403)', async () => {
    await request(app)
      .put(`/api/join-requests/${requestAId}/accept`)
      .set(authed(outsiderToken))
      .expect(403);
    await request(app)
      .put(`/api/join-requests/${requestAId}/reject`)
      .set(authed(tokenA))
      .expect(403);
  });

  it('accepts a request, updates status to accepted, and adds student to teamMembers', async () => {
    const res = await request(app)
      .put(`/api/join-requests/${requestAId}/accept`)
      .set(authed(ownerToken))
      .expect(200);

    assert.equal(res.body.success, true);
    assert.equal(res.body.joinRequest.status, 'accepted');
    const memberIds = res.body.project.teamMembers.map((m) => m._id);
    assert.deepEqual(
      new Set(memberIds),
      new Set([ownerUser._id.toString(), studentA._id.toString()])
    );

    // Confirm project details reflect the new team member
    const details = await request(app)
      .get(`/api/projects/${project._id}`)
      .set(authed(tokenA))
      .expect(200);
    assert.equal(details.body.project.teamMembers.length, 2);
    assert.equal(details.body.myJoinRequest.status, 'accepted');

    // Confirm student's own requests show accepted
    const myReqs = await request(app)
      .get('/api/join-requests/my')
      .set(authed(tokenA))
      .expect(200);
    assert.equal(myReqs.body.joinRequests[0].status, 'accepted');
  });

  it('prevents accepting requests when the project team is already full', async () => {
    const res = await request(app)
      .put(`/api/join-requests/${requestBId}/accept`)
      .set(authed(ownerToken))
      .expect(400);

    assert.equal(res.body.success, false);
    assert.match(res.body.message, /full/i);

    // Request B remains pending
    const myB = await request(app)
      .get('/api/join-requests/my')
      .set(authed(tokenB))
      .expect(200);
    assert.equal(myB.body.joinRequests[0].status, 'pending');
  });

  it('rejects a pending request and prevents re-processing an already processed request', async () => {
    const rejectRes = await request(app)
      .put(`/api/join-requests/${requestBId}/reject`)
      .set(authed(ownerToken))
      .expect(200);

    assert.equal(rejectRes.body.success, true);
    assert.equal(rejectRes.body.joinRequest.status, 'rejected');

    // Cannot accept or reject an already rejected request
    await request(app)
      .put(`/api/join-requests/${requestBId}/accept`)
      .set(authed(ownerToken))
      .expect(400);
    await request(app)
      .put(`/api/join-requests/${requestBId}/reject`)
      .set(authed(ownerToken))
      .expect(400);

    // Rejected student cannot send duplicate request
    await request(app)
      .post(`/api/projects/${project._id}/join`)
      .set(authed(tokenB))
      .send({ message: 'Re-applying' })
      .expect(409);
  });

  it('returns 404 for unknown or malformed project/request ids', async () => {
    await request(app)
      .post('/api/projects/not-valid/join')
      .set(authed(outsiderToken))
      .send({})
      .expect(404);
    await request(app)
      .get('/api/projects/63b8cd000000000000000099/requests')
      .set(authed(ownerToken))
      .expect(404);
    await request(app)
      .put('/api/join-requests/not-valid/accept')
      .set(authed(ownerToken))
      .expect(404);
    await request(app)
      .put('/api/join-requests/63b8cd000000000000000099/reject')
      .set(authed(ownerToken))
      .expect(404);
  });
});
