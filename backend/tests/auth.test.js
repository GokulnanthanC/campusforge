import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import mongoose from 'mongoose';
import { Query } from 'mingo';

// Must be set before src/app.js and the token utils are imported:
// - NODE_ENV=test disables rate limiting so the suite stays fast.
// - JWT_SECRET must satisfy the >32-char, non-placeholder guard.
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-used-only-by-the-test-suite-0123456789abcdef';

const TEST_PASSWORD = 'password123';

// Test database: an in-memory store behind the exact Mongoose surface the
// app uses (findOne/findById/deleteOne + the collection writes in save()).
// mongodb-memory-server downloads and spawns a real mongod binary, which
// this machine's security software refuses to launch from node_modules
// (spawn UNKNOWN, errno -4094), so tests run against this store instead.
// Everything above the persistence boundary is real: schema validators,
// the bcrypt pre-save hook, comparePassword(), toJSON stripping, the
// controllers, and protect's per-request lookup. Note: this store does
// not enforce unique indexes (only a real MongoDB does), so the
// duplicate-email test exercises the controller's pre-check, not the race.

const store = new Map(); // _id (string) -> plain document object

const matchesQuery = (doc, query) =>
  new Query(query).test({ ...doc, _id: doc._id.toString() });

const snapshot = (doc) => ({
  ...doc,
  _id: doc._id.toString(),
  skills: [...(doc.skills || [])],
  interests: [...(doc.interests || [])],
});

const findStored = (query) => {
  for (const doc of store.values()) {
    if (matchesQuery(doc, query)) return doc;
  }
  return null;
};

// A thenable stand-in for a Mongoose Query: supports .select('+password')
// (records the projection) and resolves to a hydrated document (or null).
const makeQuery = (produce) => {
  let includePassword = false;
  const query = {
    select(projection) {
      if (typeof projection === 'string' && projection.includes('+password')) {
        includePassword = true;
      }
      return query;
    },
    then(onFulfilled, onRejected) {
      return Promise.resolve()
        .then(() => produce(includePassword))
        .then(onFulfilled, onRejected);
    },
    catch(onRejected) {
      return query.then(undefined, onRejected);
    },
  };
  return query;
};

const hydrate = (stored, includePassword) => {
  if (!stored) return null;
  const data = snapshot(stored);
  if (!includePassword) delete data.password;
  return new User(data);
};

const installTestPersistence = () => {
  User.findOne = (query) => makeQuery((include) => hydrate(findStored(query), include));
  User.findById = (id) =>
    makeQuery((include) => hydrate(findStored({ _id: id?.toString() }), include));
  User.deleteOne = async (query) => {
    const found = findStored(query);
    if (!found) return { deletedCount: 0 };
    store.delete(found._id.toString());
    return { deletedCount: 1 };
  };

  // Mongoose 9 save(): validate -> pre-save hooks (bcrypt hashing,
  // timestamps) -> this[modelCollectionSymbol].insertOne/updateOne.
  // Only that final write is replaced with the in-memory store.
  const collection = User.collection;
  collection.insertOne = async (doc) => {
    store.set(doc._id.toString(), snapshot(doc));
    return { acknowledged: true, insertedId: doc._id };
  };
  collection.updateOne = async (filter, update) => {
    const found = findStored(filter);
    if (!found) return { acknowledged: true, matchedCount: 0, modifiedCount: 0 };
    const next = { ...found };
    for (const [path, value] of Object.entries(update.$set || {})) {
      next[path] = value;
    }
    for (const path of Object.keys(update.$unset || {})) {
      delete next[path];
    }
    store.set(found._id.toString(), next);
    return { acknowledged: true, matchedCount: 1, modifiedCount: 1 };
  };
};

let app;
let User;

before(async () => {
  User = (await import('../src/models/User.js')).default;
  installTestPersistence();
  app = (await import('../src/app.js')).default;
});

after(async () => {
  // No live connection to close (the store is in-memory); kept for symmetry.
});

const registerPayload = (overrides = {}) => ({
  fullName: 'Test User',
  email: 'test@example.com',
  password: TEST_PASSWORD,
  ...overrides,
});

describe('POST /api/auth/register', () => {
  it('registers a user, returns a token, and never returns the password', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send(registerPayload({ email: 'Alice@Example.com' }));

    assert.equal(res.status, 201);
    assert.equal(res.body.success, true);
    assert.equal(typeof res.body.token, 'string');
    assert.ok(res.body.token.length > 0);
    assert.equal(res.body.user.fullName, 'Test User');
    assert.equal(res.body.user.email, 'alice@example.com'); // normalized
    assert.equal(res.body.user.role, 'student');
    assert.ok(!('password' in res.body.user));
    assert.ok(!JSON.stringify(res.body).includes('password'));

    // The stored value must be a bcrypt hash, not the plain password.
    const stored = await User.findOne({ email: 'alice@example.com' }).select('+password');
    assert.ok(stored.password.startsWith('$2'));
    assert.equal(stored.password.length, 60);
    assert.notEqual(stored.password, TEST_PASSWORD);
    assert.equal(await stored.comparePassword(TEST_PASSWORD), true);
  });

  it('ignores a client-supplied role (no privilege escalation)', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send(registerPayload({ email: 'mallory@example.com', role: 'admin' }));

    assert.equal(res.status, 201);
    assert.equal(res.body.user.role, 'student');
  });

  it('rejects a duplicate email with 409', async () => {
    const first = await request(app)
      .post('/api/auth/register')
      .send(registerPayload({ email: 'dup@example.com' }));
    assert.equal(first.status, 201);

    const second = await request(app)
      .post('/api/auth/register')
      .send(registerPayload({ email: 'DUP@example.com', fullName: 'Second User' }));
    assert.equal(second.status, 409);
  });

  it('rejects invalid payloads with 400 and per-field details', async () => {
    const cases = [
      [{ email: 'not-an-email' }, 'email'],
      [{ password: 'short' }, 'password'],
      [{ password: 'a'.repeat(100) }, 'password'], // >72 bytes: bcrypt truncation guard
      [{ email: 12345 }, 'email'], // non-string field (previously crashed as 500)
      [{ password: 12345678 }, 'password'],
    ];

    for (const [overrides, field] of cases) {
      const res = await request(app)
        .post('/api/auth/register')
        .send(registerPayload({ email: 'invalid@example.com', ...overrides }));
      assert.equal(res.status, 400, `expected 400 for ${JSON.stringify(overrides)}`);
      assert.equal(res.body.success, false);
      assert.ok(field in (res.body.details || {}), `expected details.${field}`);
    }

    const missingName = await request(app)
      .post('/api/auth/register')
      .send({ email: 'noname@example.com', password: TEST_PASSWORD });
    assert.equal(missingName.status, 400);
    assert.ok('fullName' in (missingName.body.details || {}));
  });
});

describe('POST /api/auth/login', () => {
  it('logs in with correct credentials (case-insensitive email)', async () => {
    await request(app)
      .post('/api/auth/register')
      .send(registerPayload({ email: 'bob@example.com' }))
      .expect(201);

    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'BOB@example.com', password: TEST_PASSWORD });

    assert.equal(res.status, 200);
    assert.equal(typeof res.body.token, 'string');
    assert.equal(res.body.user.email, 'bob@example.com');
    assert.ok(!JSON.stringify(res.body).includes('password'));
  });

  it('rejects a wrong password with a generic 401', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'bob@example.com', password: 'wrong-password' });

    assert.equal(res.status, 401);
    assert.equal(res.body.message, 'Invalid credentials');
  });

  it('rejects an unknown email with the same generic 401', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'nobody@example.com', password: TEST_PASSWORD });

    assert.equal(res.status, 401);
    assert.equal(res.body.message, 'Invalid credentials');
  });

  it('rejects missing fields with 400', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'bob@example.com' });

    assert.equal(res.status, 400);
    assert.ok('password' in (res.body.details || {}));
  });
});

describe('GET /api/auth/me (protected)', () => {
  let token;

  before(async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send(registerPayload({ email: 'carol@example.com' }))
      .expect(201);
    token = res.body.token;
  });

  it('returns the current user with a valid token', async () => {
    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`);

    assert.equal(res.status, 200);
    assert.equal(res.body.user.email, 'carol@example.com');
    assert.ok(!JSON.stringify(res.body).includes('password'));
  });

  it('rejects requests without a token with 401', async () => {
    const res = await request(app).get('/api/auth/me');
    assert.equal(res.status, 401);
  });

  it('rejects a garbage token with 401', async () => {
    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', 'Bearer not-a-real-token');
    assert.equal(res.status, 401);
  });

  it('rejects a token whose user was deleted (per-request DB re-check)', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send(registerPayload({ email: 'dave@example.com' }))
      .expect(201);

    await User.deleteOne({ email: 'dave@example.com' });

    const me = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${res.body.token}`);
    assert.equal(me.status, 401);
  });
});

describe('JWT secret guard', () => {
  it('refuses missing, short, and placeholder secrets', async () => {
    const { validateJwtSecret } = await import('../src/utils/token.js');
    const original = process.env.JWT_SECRET;

    try {
      delete process.env.JWT_SECRET;
      assert.throws(() => validateJwtSecret(), /JWT_SECRET is not set/);

      process.env.JWT_SECRET = 'short';
      assert.throws(() => validateJwtSecret(), /too short/);

      process.env.JWT_SECRET = 'change-me-to-a-long-random-secret';
      assert.throws(() => validateJwtSecret(), /placeholder/);

      process.env.JWT_SECRET = original;
      assert.doesNotThrow(() => validateJwtSecret());
    } finally {
      process.env.JWT_SECRET = original;
    }
  });
});

describe('unknown routes', () => {
  it('returns 404 for unknown API routes', async () => {
    const res = await request(app).get('/api/does-not-exist');
    assert.equal(res.status, 404);
    assert.equal(res.body.success, false);
  });

  it('health check still responds', async () => {
    const res = await request(app).get('/api/health');
    assert.equal(res.status, 200);
    assert.deepEqual(res.body, { status: 'ok' });
  });
});
