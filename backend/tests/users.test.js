import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { installInMemoryUserDb } from './helpers/inMemoryUserDb.js';

// Must be set before src/app.js and the token utils are imported:
// - NODE_ENV=test disables rate limiting so the suite stays fast.
// - JWT_SECRET must satisfy the >32-char, non-placeholder guard.
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-used-only-by-the-test-suite-0123456789abcdef';

const TEST_PASSWORD = 'password123';

// Test database: shared in-memory store (see helpers/inMemoryUserDb.js).

let app;
let User;
let requester; // the "me" user for authenticated calls
let requesterToken;

const seedUser = async (overrides = {}) => {
  const user = new User({
    fullName: 'Seed User',
    email: `seed-${Math.random().toString(36).slice(2, 10)}@example.com`,
    password: TEST_PASSWORD,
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
  installInMemoryUserDb(User);
  app = (await import('../src/app.js')).default;

  requester = await seedUser({
    fullName: 'Requester One',
    email: 'requester@example.com',
    collegeName: 'Requester College',
  });
  requesterToken = await tokenFor(requester);
});

after(async () => {
  // No live connection to close (the store is in-memory); kept for symmetry.
});

describe('PUT /api/users/me', () => {
  it('updates the caller profile (partial) and returns the full user', async () => {
    const res = await request(app)
      .put('/api/users/me')
      .set(authed(requesterToken))
      .send({
        fullName: 'Requester Updated',
        collegeName: 'New College',
        department: 'Computer Science',
        yearOfStudy: 3,
        bio: 'I build things.',
        profilePicture: 'https://example.com/avatar.png',
        skills: [' JavaScript ', 'react', 'React', ''],
        interests: ['AI', 'Music'],
      });

    assert.equal(res.status, 200);
    assert.equal(res.body.user.fullName, 'Requester Updated');
    assert.equal(res.body.user.collegeName, 'New College');
    assert.equal(res.body.user.department, 'Computer Science');
    assert.equal(res.body.user.yearOfStudy, 3);
    assert.equal(res.body.user.bio, 'I build things.');
    assert.equal(res.body.user.profilePicture, 'https://example.com/avatar.png');
    // Normalized: trimmed, empties dropped, case-insensitive dedupe.
    assert.deepEqual(res.body.user.skills, ['JavaScript', 'react']);
    assert.deepEqual(res.body.user.interests, ['AI', 'Music']);
    // Own profile keeps the email, never the password.
    assert.equal(res.body.user.email, 'requester@example.com');
    assert.ok(!('password' in res.body.user));

    // Persisted, not just echoed.
    const stored = await User.findById(requester._id);
    assert.equal(stored.fullName, 'Requester Updated');
    assert.equal(stored.collegeName, 'New College');
  });

  it('ignores mass-assignment fields (role/email/password/_id)', async () => {
    const res = await request(app)
      .put('/api/users/me')
      .set(authed(requesterToken))
      .send({
        role: 'admin',
        email: 'hijacked@example.com',
        password: 'hijacked-password',
        _id: '63b8cd000000000000000001',
        bio: 'Still me.',
      });

    assert.equal(res.status, 200);
    assert.equal(res.body.user.role, 'student');
    assert.equal(res.body.user.email, 'requester@example.com');
    assert.equal(res.body.user.bio, 'Still me.');

    // Original credentials still work; the injected ones do not.
    await request(app)
      .post('/api/auth/login')
      .send({ email: 'requester@example.com', password: TEST_PASSWORD })
      .expect(200);
    await request(app)
      .post('/api/auth/login')
      .send({ email: 'requester@example.com', password: 'hijacked-password' })
      .expect(401);
  });

  it('cannot touch another user (IDOR regression)', async () => {
    const victim = await seedUser({ fullName: 'Victim User', bio: 'Original bio' });

    const res = await request(app)
      .put('/api/users/me')
      .set(authed(requesterToken))
      .send({ _id: victim._id.toString(), email: victim.email, bio: 'Pwned bio' });

    assert.equal(res.status, 200);
    assert.equal(res.body.user._id, requester._id.toString());
    assert.equal(res.body.user.bio, 'Pwned bio'); // applied to the caller only

    const storedVictim = await User.findById(victim._id);
    assert.equal(storedVictim.bio, 'Original bio');
  });

  it('rejects invalid payloads with 400 and per-field details', async () => {
    const cases = [
      [{ fullName: '' }, 'fullName'],
      [{ fullName: 'x'.repeat(101) }, 'fullName'],
      [{ fullName: 42 }, 'fullName'],
      [{ bio: 'x'.repeat(501) }, 'bio'],
      [{ collegeName: 'x'.repeat(201) }, 'collegeName'],
      [{ department: 'x'.repeat(101) }, 'department'],
      [{ yearOfStudy: 5 }, 'yearOfStudy'],
      [{ yearOfStudy: '2' }, 'yearOfStudy'],
      [{ profilePicture: 'http://insecure.example/a.png' }, 'profilePicture'],
      [{ profilePicture: 'not a url' }, 'profilePicture'],
      [{ skills: 'JavaScript' }, 'skills'],
      // 21 DISTINCT skills (identical values would dedupe to 1 — valid input)
      [{ skills: Array.from({ length: 21 }, (_, i) => `skill-${i}`) }, 'skills'],
      [{ skills: ['x'.repeat(51)] }, 'skills'],
      [{ interests: [42] }, 'interests'],
    ];

    for (const [payload, field] of cases) {
      const res = await request(app)
        .put('/api/users/me')
        .set(authed(requesterToken))
        .send(payload);
      assert.equal(res.status, 400, `expected 400 for ${JSON.stringify(payload)?.slice(0, 80)}`);
      assert.ok(field in (res.body.details || {}), `expected details.${field}`);
    }
  });

  it('clears yearOfStudy with null', async () => {
    const res = await request(app)
      .put('/api/users/me')
      .set(authed(requesterToken))
      .send({ yearOfStudy: null });
    assert.equal(res.status, 200);
    assert.equal(res.body.user.yearOfStudy ?? null, null);
  });

  it('rejects an empty update with 400', async () => {
    const res = await request(app)
      .put('/api/users/me')
      .set(authed(requesterToken))
      .send({});
    assert.equal(res.status, 400);
  });

  it('requires authentication', async () => {
    await request(app).put('/api/users/me').send({ bio: 'x' }).expect(401);
  });
});

describe('GET /api/users/me and GET /api/users/:id', () => {
  it('returns the caller full profile at /me (email included, no password)', async () => {
    const res = await request(app)
      .get('/api/users/me')
      .set(authed(requesterToken))
      .expect(200);
    assert.equal(res.body.user.email, 'requester@example.com');
    assert.ok(!('password' in res.body.user));
  });

  it('returns a public projection for another user (no email/role/password)', async () => {
    const other = await seedUser({
      fullName: 'Public Person',
      collegeName: 'Public College',
      department: 'Physics',
      yearOfStudy: 2,
      skills: ['Python'],
    });

    const res = await request(app)
      .get(`/api/users/${other._id}`)
      .set(authed(requesterToken))
      .expect(200);

    assert.equal(res.body.user.fullName, 'Public Person');
    assert.deepEqual(res.body.user.skills, ['Python']);
    assert.ok(!('email' in res.body.user));
    assert.ok(!('role' in res.body.user));
    assert.ok(!('password' in res.body.user));
    assert.ok(!JSON.stringify(res.body).includes(other.email));
  });

  it('returns 404 for unknown and malformed ids (never 500)', async () => {
    await request(app)
      .get('/api/users/63b8cd000000000000000099')
      .set(authed(requesterToken))
      .expect(404);
    await request(app)
      .get('/api/users/not-an-object-id')
      .set(authed(requesterToken))
      .expect(404);
  });

  it('requires authentication for /:id', async () => {
    await request(app).get(`/api/users/${requester._id}`).expect(401);
  });
});

describe('GET /api/users (discovery)', () => {
  let alice;
  let bob;
  let carol;

  const names = (res) => res.body.users.map((u) => u.fullName);

  before(async () => {
    alice = await seedUser({
      fullName: 'Alice Engineer',
      email: 'alice@example.com',
      collegeName: 'Tech University',
      department: 'Computer Science',
      yearOfStudy: 3,
      skills: ['React', 'Node.js'],
      interests: ['AI', 'Robotics'],
    });
    bob = await seedUser({
      fullName: 'Bob Designer',
      email: 'bob@example.com',
      collegeName: 'Design Institute',
      department: 'UX Design',
      yearOfStudy: 2,
      skills: ['Figma', 'React'],
      interests: ['AI', 'Art'],
    });
    carol = await seedUser({
      fullName: 'Carol Scientist',
      email: 'carol@example.com',
      collegeName: 'Tech University',
      department: 'Biology',
      yearOfStudy: 4,
      skills: ['Python'],
      interests: ['Genetics'],
    });
  });

  it('requires authentication', async () => {
    await request(app).get('/api/users').expect(401);
  });

  it('lists other students without email/role/password, excluding the requester', async () => {
    const res = await request(app)
      .get('/api/users')
      .set(authed(requesterToken))
      .expect(200);

    assert.equal(res.body.success, true);
    assert.ok(Array.isArray(res.body.users));
    assert.ok(!names(res).includes('Requester Updated'));
    assert.ok(names(res).includes('Alice Engineer'));
    for (const user of res.body.users) {
      assert.ok(!('email' in user), 'email must not be exposed');
      assert.ok(!('role' in user), 'role must not be exposed');
      assert.ok(!('password' in user), 'password must not be exposed');
    }
    assert.ok(res.body.pagination.total >= 3);
  });

  it('searches name, college, and department (case-insensitive substring)', async () => {
    const byName = await request(app)
      .get('/api/users?search=alice')
      .set(authed(requesterToken))
      .expect(200);
    assert.deepEqual(names(byName), ['Alice Engineer']);

    const byCollege = await request(app)
      .get('/api/users?search=TECH%20UNIVERSITY')
      .set(authed(requesterToken))
      .expect(200);
    assert.deepEqual(new Set(names(byCollege)), new Set(['Alice Engineer', 'Carol Scientist']));

    const byDepartment = await request(app)
      .get('/api/users?search=biology')
      .set(authed(requesterToken))
      .expect(200);
    assert.deepEqual(names(byDepartment), ['Carol Scientist']);
  });

  it('treats regex metacharacters literally (no pattern probing)', async () => {
    const res = await request(app)
      .get('/api/users?search=.*')
      .set(authed(requesterToken))
      .expect(200);
    assert.equal(res.body.pagination.total, 0);
  });

  it('rejects over-long search values with 400', async () => {
    const res = await request(app)
      .get(`/api/users?search=${'a'.repeat(101)}`)
      .set(authed(requesterToken));
    assert.equal(res.status, 400);
    assert.ok('search' in (res.body.details || {}));
  });

  it('filters by college and department substrings', async () => {
    const byCollege = await request(app)
      .get('/api/users?college=tech')
      .set(authed(requesterToken))
      .expect(200);
    assert.deepEqual(new Set(names(byCollege)), new Set(['Alice Engineer', 'Carol Scientist']));

    const byDepartment = await request(app)
      .get('/api/users?department=design')
      .set(authed(requesterToken))
      .expect(200);
    assert.deepEqual(names(byDepartment), ['Bob Designer']);
  });

  it('filters by year exactly and rejects invalid years', async () => {
    const res = await request(app)
      .get('/api/users?year=2')
      .set(authed(requesterToken))
      .expect(200);
    // 'Public Person' (seeded in the /:id suite above) also has year 2.
    assert.deepEqual(new Set(names(res)), new Set(['Bob Designer', 'Public Person']));

    for (const bad of ['year=9', 'year=abc', 'year=0']) {
      const badRes = await request(app)
        .get(`/api/users?${bad}`)
        .set(authed(requesterToken));
      assert.equal(badRes.status, 400, `${bad} should be 400`);
      assert.ok('year' in (badRes.body.details || {}));
    }
  });

  it('requires ALL listed skills/interests (case-insensitive)', async () => {
    const reactDevs = await request(app)
      .get('/api/users?skills=react')
      .set(authed(requesterToken))
      .expect(200);
    assert.deepEqual(new Set(names(reactDevs)), new Set(['Alice Engineer', 'Bob Designer']));

    const both = await request(app)
      .get('/api/users?skills=react,node.js')
      .set(authed(requesterToken))
      .expect(200);
    assert.deepEqual(names(both), ['Alice Engineer']);

    const aiFans = await request(app)
      .get('/api/users?interests=AI')
      .set(authed(requesterToken))
      .expect(200);
    assert.deepEqual(new Set(names(aiFans)), new Set(['Alice Engineer', 'Bob Designer']));
  });

  it('combines filters with AND semantics', async () => {
    const res = await request(app)
      .get('/api/users?college=tech&year=3')
      .set(authed(requesterToken))
      .expect(200);
    assert.deepEqual(names(res), ['Alice Engineer']);

    const none = await request(app)
      .get('/api/users?search=alice&department=biology')
      .set(authed(requesterToken))
      .expect(200);
    assert.equal(none.body.pagination.total, 0);
  });

  it('rejects NoSQL operator injection attempts with 400', async () => {
    const res = await request(app)
      .get('/api/users?year[$gt]=0')
      .set(authed(requesterToken));
    assert.equal(res.status, 400);
    // The offending key is reported verbatim ('year[$gt]').
    assert.ok(
      Object.keys(res.body.details || {}).some((key) => key.includes('year')),
      'expected a year-related validation detail'
    );

    const res2 = await request(app)
      .get('/api/users?search[$ne]=x')
      .set(authed(requesterToken));
    assert.equal(res2.status, 400);
  });

  it('paginates correctly: disjoint pages, totals, clamp, out-of-range page', async () => {
    const page1 = await request(app)
      .get('/api/users?limit=2&page=1')
      .set(authed(requesterToken))
      .expect(200);
    assert.equal(page1.body.users.length, 2);
    assert.equal(page1.body.pagination.limit, 2);
    assert.equal(page1.body.pagination.page, 1);
    assert.equal(page1.body.pagination.hasNextPage, true);
    assert.equal(page1.body.pagination.hasPrevPage, false);
    const total = page1.body.pagination.total;
    assert.equal(page1.body.pagination.totalPages, Math.ceil(total / 2));

    const page2 = await request(app)
      .get('/api/users?limit=2&page=2')
      .set(authed(requesterToken))
      .expect(200);
    const page1Ids = new Set(page1.body.users.map((u) => u._id));
    for (const user of page2.body.users) {
      assert.ok(!page1Ids.has(user._id), 'pages must be disjoint');
    }

    const clamped = await request(app)
      .get('/api/users?limit=999')
      .set(authed(requesterToken))
      .expect(200);
    assert.equal(clamped.body.pagination.limit, 50);

    const beyond = await request(app)
      .get('/api/users?page=9999')
      .set(authed(requesterToken))
      .expect(200);
    assert.deepEqual(beyond.body.users, []);
    assert.equal(beyond.body.pagination.hasNextPage, false);

    for (const bad of ['page=abc', 'limit=xyz']) {
      const badRes = await request(app)
        .get(`/api/users?${bad}`)
        .set(authed(requesterToken));
      assert.equal(badRes.status, 400, `${bad} should be 400`);
    }
  });
});
