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
let JoinRequest;
let Task;
let Notification;

let ownerUser;
let ownerToken;
let studentA;
let tokenA;
let studentB;
let tokenB;

const seedUser = async (overrides = {}) => {
  const user = new User({
    fullName: 'Notify Student',
    email: `notify-${Math.random().toString(36).slice(2, 10)}@example.com`,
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

before(async () => {
  User = (await import('../src/models/User.js')).default;
  Project = (await import('../src/models/Project.js')).default;
  JoinRequest = (await import('../src/models/JoinRequest.js')).default;
  Task = (await import('../src/models/Task.js')).default;
  Notification = (await import('../src/models/Notification.js')).default;

  installInMemoryUserDb(User);
  installInMemoryProjectDb(Project, User);
  installInMemoryJoinRequestDb(JoinRequest, Project, User);
  installInMemoryTaskDb(Task, User);
  installInMemoryNotificationDb(Notification, Project);
  app = (await import('../src/app.js')).default;

  ownerUser = await seedUser({ fullName: 'Owner Alice', email: 'notif.alice@example.com' });
  ownerToken = await tokenFor(ownerUser);

  studentA = await seedUser({ fullName: 'Student Bob', email: 'notif.bob@example.com' });
  tokenA = await tokenFor(studentA);

  studentB = await seedUser({ fullName: 'Student Carol', email: 'notif.carol@example.com' });
  tokenB = await tokenFor(studentB);
});

describe('Notification Events & Delivery', () => {
  let project;
  let reqAId;
  let reqBId;
  let taskId;

  before(async () => {
    const res = await request(app)
      .post('/api/projects')
      .set(authed(ownerToken))
      .send({
        title: 'Notification Hub Project',
        description: 'Testing automatic notifications across project workflows.',
        category: 'Web Development',
        teamSize: 4,
      })
      .expect(201);
    project = res.body.project;
  });

  it('Event 1: notifies project owner when a student sends a join request', async () => {
    const jrA = await request(app)
      .post(`/api/projects/${project._id}/join`)
      .set(authed(tokenA))
      .send({ message: 'Would love to collaborate!' })
      .expect(201);
    reqAId = jrA.body.joinRequest._id;

    const jrB = await request(app)
      .post(`/api/projects/${project._id}/join`)
      .set(authed(tokenB))
      .send({ message: 'Happy to help with QA.' })
      .expect(201);
    reqBId = jrB.body.joinRequest._id;

    const ownerNotifs = await request(app)
      .get('/api/notifications')
      .set(authed(ownerToken))
      .expect(200);

    assert.equal(ownerNotifs.body.unreadCount, 2);
    assert.equal(ownerNotifs.body.notifications[0].type, 'join_request_received');
    assert.equal(ownerNotifs.body.notifications[0].isRead, false);
    assert.equal(ownerNotifs.body.notifications[0].relatedProject._id, project._id);
    assert.ok(ownerNotifs.body.notifications.some((n) => n.relatedRequest === reqAId));
  });

  it('Event 2: notifies student when project owner accepts their join request', async () => {
    await request(app)
      .put(`/api/join-requests/${reqAId}/accept`)
      .set(authed(ownerToken))
      .expect(200);

    const bobNotifs = await request(app)
      .get('/api/notifications')
      .set(authed(tokenA))
      .expect(200);

    assert.equal(bobNotifs.body.unreadCount, 1);
    assert.equal(bobNotifs.body.notifications[0].type, 'join_request_accepted');
    assert.equal(bobNotifs.body.notifications[0].relatedRequest, reqAId);
    assert.match(bobNotifs.body.notifications[0].message, /accepted/i);
  });

  it('Event 3: notifies student when project owner rejects their join request', async () => {
    await request(app)
      .put(`/api/join-requests/${reqBId}/reject`)
      .set(authed(ownerToken))
      .expect(200);

    const carolNotifs = await request(app)
      .get('/api/notifications')
      .set(authed(tokenB))
      .expect(200);

    assert.equal(carolNotifs.body.unreadCount, 1);
    assert.equal(carolNotifs.body.notifications[0].type, 'join_request_rejected');
    assert.equal(carolNotifs.body.notifications[0].relatedRequest, reqBId);
    assert.match(carolNotifs.body.notifications[0].message, /declined/i);
  });

  it('Event 4: notifies student when assigned a task', async () => {
    const taskRes = await request(app)
      .post(`/api/projects/${project._id}/tasks`)
      .set(authed(ownerToken))
      .send({
        title: 'Implement Bell UI',
        assignedTo: studentA._id.toString(),
        priority: 'high',
      })
      .expect(201);
    taskId = taskRes.body.task._id;

    const bobNotifs = await request(app)
      .get('/api/notifications')
      .set(authed(tokenA))
      .expect(200);

    assert.equal(bobNotifs.body.unreadCount, 2);
    assert.equal(bobNotifs.body.notifications[0].type, 'task_assigned');
    assert.equal(bobNotifs.body.notifications[0].relatedTask, taskId);
    assert.match(bobNotifs.body.notifications[0].message, /Implement Bell UI/);
  });

  it('Event 5: notifies collaborators when a task status changes', async () => {
    // Student Bob marks his assigned task as completed -> Owner Alice is notified
    await request(app)
      .patch(`/api/tasks/${taskId}/status`)
      .set(authed(tokenA))
      .send({ status: 'completed' })
      .expect(200);

    const ownerNotifs = await request(app)
      .get('/api/notifications')
      .set(authed(ownerToken))
      .expect(200);

    const statusNotif = ownerNotifs.body.notifications.find(
      (n) => n.type === 'task_status_changed'
    );
    assert.ok(statusNotif, 'expected task_status_changed notification for owner');
    assert.equal(statusNotif.relatedTask, taskId);
    assert.match(statusNotif.message, /Completed/);
  });
});

describe('Notification CRUD & Security', () => {
  let aliceNotifId;

  it('requires authentication on all notification routes', async () => {
    await request(app).get('/api/notifications').expect(401);
    await request(app).post('/api/notifications').send({ title: 'A', message: 'B' }).expect(401);
    await request(app).put('/api/notifications/read-all').expect(401);
    await request(app).put('/api/notifications/63b8cd000000000000000001/read').expect(401);
    await request(app).delete('/api/notifications/63b8cd000000000000000001').expect(401);
  });

  it('creates a notification via POST /api/notifications for caller and blocks spoofing other recipients (403)', async () => {
    const created = await request(app)
      .post('/api/notifications')
      .set(authed(ownerToken))
      .send({
        title: 'Custom reminder',
        message: 'Review pull requests before Friday.',
        type: 'general',
      })
      .expect(201);

    assert.equal(created.body.notification.title, 'Custom reminder');
    assert.equal(created.body.notification.isRead, false);
    aliceNotifId = created.body.notification._id;

    // Student cannot target another user
    await request(app)
      .post('/api/notifications')
      .set(authed(tokenA))
      .send({
        recipient: ownerUser._id.toString(),
        title: 'Spoofed',
        message: 'Unauthorized target',
      })
      .expect(403);
  });

  it('prevents other users from marking or deleting someone else notification (403)', async () => {
    await request(app)
      .put(`/api/notifications/${aliceNotifId}/read`)
      .set(authed(tokenA))
      .expect(403);

    await request(app)
      .delete(`/api/notifications/${aliceNotifId}`)
      .set(authed(tokenA))
      .expect(403);
  });

  it('marks a single notification as read, filters unreadOnly, marks all as read, and deletes', async () => {
    const markOne = await request(app)
      .put(`/api/notifications/${aliceNotifId}/read`)
      .set(authed(ownerToken))
      .expect(200);
    assert.equal(markOne.body.notification.isRead, true);

    const unreadRes = await request(app)
      .get('/api/notifications?unreadOnly=true')
      .set(authed(ownerToken))
      .expect(200);
    assert.ok(unreadRes.body.notifications.every((n) => n.isRead === false));
    assert.ok(unreadRes.body.unreadCount > 0);

    const markAll = await request(app)
      .put('/api/notifications/read-all')
      .set(authed(ownerToken))
      .expect(200);
    assert.equal(markAll.body.unreadCount, 0);

    // Other user's unread count must remain untouched!
    const bobCheck = await request(app)
      .get('/api/notifications')
      .set(authed(tokenA))
      .expect(200);
    assert.ok(bobCheck.body.unreadCount > 0);

    await request(app)
      .delete(`/api/notifications/${aliceNotifId}`)
      .set(authed(ownerToken))
      .expect(200);
  });
});
