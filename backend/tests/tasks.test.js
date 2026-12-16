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

let ownerUser;
let ownerToken;
let memberUser;
let memberToken;
let otherMember;
let otherMemberToken;
let outsiderUser;
let outsiderToken;

const seedUser = async (overrides = {}) => {
  const user = new User({
    fullName: 'Task Student',
    email: `task-${Math.random().toString(36).slice(2, 10)}@example.com`,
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
  const Notification = (await import('../src/models/Notification.js')).default;

  installInMemoryUserDb(User);
  installInMemoryProjectDb(Project, User);
  installInMemoryJoinRequestDb(JoinRequest, Project, User);
  installInMemoryTaskDb(Task, User);
  installInMemoryNotificationDb(Notification, Project);
  app = (await import('../src/app.js')).default;

  ownerUser = await seedUser({ fullName: 'Owner Alice', email: 'task.owner@example.com' });
  ownerToken = await tokenFor(ownerUser);

  memberUser = await seedUser({ fullName: 'Member Bob', email: 'task.member@example.com' });
  memberToken = await tokenFor(memberUser);

  otherMember = await seedUser({ fullName: 'Member Carol', email: 'task.carol@example.com' });
  otherMemberToken = await tokenFor(otherMember);

  outsiderUser = await seedUser({ fullName: 'Outsider Eve', email: 'task.eve@example.com' });
  outsiderToken = await tokenFor(outsiderUser);
});

describe('Project-Based Task Management', () => {
  let project;
  let taskId1;
  let taskId2;

  before(async () => {
    const created = await request(app)
      .post('/api/projects')
      .set(authed(ownerToken))
      .send({
        title: 'Task Tracker Project',
        description: 'Collaborative campus project with tasks and assignments.',
        category: 'Web Development',
        teamSize: 4,
      })
      .expect(201);
    project = created.body.project;

    // Add memberUser and otherMember via join request acceptance workflow
    for (const tok of [memberToken, otherMemberToken]) {
      const jr = await request(app)
        .post(`/api/projects/${project._id}/join`)
        .set(authed(tok))
        .send({ message: 'Joining!' })
        .expect(201);
      await request(app)
        .put(`/api/join-requests/${jr.body.joinRequest._id}/accept`)
        .set(authed(ownerToken))
        .expect(200);
    }
  });

  it('requires authentication on task endpoints', async () => {
    await request(app).get(`/api/projects/${project._id}/tasks`).expect(401);
    await request(app).post(`/api/projects/${project._id}/tasks`).send({ title: 'X' }).expect(401);
    await request(app).get('/api/tasks/63b8cd000000000000000001').expect(401);
    await request(app).put('/api/tasks/63b8cd000000000000000001').send({ status: 'completed' }).expect(401);
    await request(app).delete('/api/tasks/63b8cd000000000000000001').expect(401);
  });

  it('prevents non-members (outsiders) from accessing or creating tasks (403)', async () => {
    await request(app)
      .get(`/api/projects/${project._id}/tasks`)
      .set(authed(outsiderToken))
      .expect(403);

    await request(app)
      .post(`/api/projects/${project._id}/tasks`)
      .set(authed(outsiderToken))
      .send({ title: 'Unauthorized task' })
      .expect(403);
  });

  it('prevents non-owner team members from creating tasks (403)', async () => {
    await request(app)
      .post(`/api/projects/${project._id}/tasks`)
      .set(authed(memberToken))
      .send({ title: 'Member trying to create task' })
      .expect(403);
  });

  it('allows project owner to create tasks and assign them to team members', async () => {
    const res1 = await request(app)
      .post(`/api/projects/${project._id}/tasks`)
      .set(authed(ownerToken))
      .send({
        title: 'Build authentication API',
        description: 'Set up JWT middleware and user routes.',
        assignedTo: memberUser._id.toString(),
        priority: 'high',
        dueDate: '2027-04-15',
        status: 'todo',
      })
      .expect(201);

    assert.equal(res1.body.success, true);
    assert.equal(res1.body.task.title, 'Build authentication API');
    assert.equal(res1.body.task.priority, 'high');
    assert.equal(res1.body.task.status, 'todo');
    assert.equal(res1.body.task.assignedTo._id, memberUser._id.toString());
    assert.equal(res1.body.task.createdBy._id, ownerUser._id.toString());
    assert.ok(res1.body.task.createdAt);
    taskId1 = res1.body.task._id;

    const res2 = await request(app)
      .post(`/api/projects/${project._id}/tasks`)
      .set(authed(ownerToken))
      .send({
        title: 'Design landing wireframe',
        priority: 'low',
        status: 'in_progress',
      })
      .expect(201);
    assert.equal(res2.body.task.assignedTo, null);
    taskId2 = res2.body.task._id;
  });

  it('rejects assigning a task to a non-member outsider (400)', async () => {
    const res = await request(app)
      .post(`/api/projects/${project._id}/tasks`)
      .set(authed(ownerToken))
      .send({
        title: 'Invalid assignment',
        assignedTo: outsiderUser._id.toString(),
      })
      .expect(400);
    assert.ok('assignedTo' in (res.body.details || {}));
  });

  it('allows project owner and team members to view and filter tasks by status and assignee', async () => {
    const allForMember = await request(app)
      .get(`/api/projects/${project._id}/tasks`)
      .set(authed(memberToken))
      .expect(200);
    assert.equal(allForMember.body.tasks.length, 2);
    assert.deepEqual(allForMember.body.summary, {
      total: 2,
      todo: 1,
      in_progress: 1,
      completed: 0,
    });

    const byStatus = await request(app)
      .get(`/api/projects/${project._id}/tasks?status=todo`)
      .set(authed(memberToken))
      .expect(200);
    assert.deepEqual(
      byStatus.body.tasks.map((t) => t.title),
      ['Build authentication API']
    );

    const byAssigneeMe = await request(app)
      .get(`/api/projects/${project._id}/tasks?assignedTo=me`)
      .set(authed(memberToken))
      .expect(200);
    assert.deepEqual(
      byAssigneeMe.body.tasks.map((t) => t.title),
      ['Build authentication API']
    );

    const byUnassigned = await request(app)
      .get(`/api/projects/${project._id}/tasks?assignedTo=unassigned`)
      .set(authed(ownerToken))
      .expect(200);
    assert.deepEqual(
      byUnassigned.body.tasks.map((t) => t.title),
      ['Design landing wireframe']
    );
  });

  it('blocks outsiders from viewing/updating/deleting individual tasks (403)', async () => {
    await request(app).get(`/api/tasks/${taskId1}`).set(authed(outsiderToken)).expect(403);
    await request(app)
      .patch(`/api/tasks/${taskId1}/status`)
      .set(authed(outsiderToken))
      .send({ status: 'completed' })
      .expect(403);
    await request(app).delete(`/api/tasks/${taskId1}`).set(authed(outsiderToken)).expect(403);
  });

  it('enforces team member permissions: assigned member can update status, cannot edit details or reassign, and cannot update another member task', async () => {
    // Assigned member updates their own task status
    const statusRes = await request(app)
      .patch(`/api/tasks/${taskId1}/status`)
      .set(authed(memberToken))
      .send({ status: 'in_progress' })
      .expect(200);
    assert.equal(statusRes.body.task.status, 'in_progress');

    // Assigned member cannot modify title or reassign
    await request(app)
      .put(`/api/tasks/${taskId1}`)
      .set(authed(memberToken))
      .send({ title: 'Tampered title' })
      .expect(403);
    await request(app)
      .patch(`/api/tasks/${taskId1}/assign`)
      .set(authed(memberToken))
      .send({ assignedTo: otherMember._id.toString() })
      .expect(403);

    // Another team member CANNOT update status of task assigned to Bob
    await request(app)
      .patch(`/api/tasks/${taskId1}/status`)
      .set(authed(otherMemberToken))
      .send({ status: 'completed' })
      .expect(403);

    // Team member CANNOT delete a task
    await request(app).delete(`/api/tasks/${taskId1}`).set(authed(memberToken)).expect(403);
  });

  it('allows project owner to update, reassign, complete, and delete tasks', async () => {
    const reassigned = await request(app)
      .patch(`/api/tasks/${taskId2}/assign`)
      .set(authed(ownerToken))
      .send({ assignedTo: otherMember._id.toString() })
      .expect(200);
    assert.equal(reassigned.body.task.assignedTo._id, otherMember._id.toString());

    const updated = await request(app)
      .put(`/api/tasks/${taskId1}`)
      .set(authed(ownerToken))
      .send({
        title: 'Build JWT authentication API',
        priority: 'urgent',
        status: 'completed',
      })
      .expect(200);
    assert.equal(updated.body.task.title, 'Build JWT authentication API');
    assert.equal(updated.body.task.priority, 'urgent');
    assert.equal(updated.body.task.status, 'completed');

    await request(app).delete(`/api/tasks/${taskId2}`).set(authed(ownerToken)).expect(200);
    await request(app).get(`/api/tasks/${taskId2}`).set(authed(ownerToken)).expect(404);
  });
});
