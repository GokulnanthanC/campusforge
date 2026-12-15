import { Query } from 'mingo';

/**
 * In-memory persistence for tests, installed behind the exact Mongoose
 * surface the app uses:
 *   - User.findOne / findById / find / countDocuments / deleteOne
 *   - the collection insertOne/updateOne that save() ends with
 *     (Mongoose 9 save(): validate -> pre-save hooks -> insertOne/updateOne)
 *
 * Why not mongodb-memory-server? It downloads and spawns a real mongod
 * binary, which this machine's security software refuses to launch from
 * node_modules (spawn UNKNOWN, errno -4094). So tests run against this
 * store instead. Everything above the persistence boundary is real:
 * schema validators, the bcrypt pre-save hook, comparePassword(), toJSON
 * stripping, controllers, middleware, and protect's per-request lookup.
 *
 * Query matching uses mingo's MongoDB query engine, so operators ($ne,
 * $or, $and, $elemMatch, $regex) behave like MongoDB. Known limitations:
 * unique indexes are NOT enforced (only a real MongoDB does that), so
 * duplicate-email tests exercise the controller's pre-check, not the
 * 11000 race; sorting is applied manually for the fields the app uses.
 */
export const installInMemoryUserDb = (User) => {
  const store = new Map(); // _id (string) -> plain document object

  // Normalize _id values (ObjectId instances from Mongoose internals vs
  // the strings we store) so equality/$ne comparisons behave like
  // MongoDB's native ObjectId comparison. RegExp/Date values and other
  // non-plain objects must pass through untouched — only plain query
  // objects are walked.
  const isPlainObject = (value) => {
    if (!value || typeof value !== 'object') return false;
    const proto = Object.getPrototypeOf(value);
    return proto === Object.prototype || proto === null;
  };

  const isObjectIdLike = (value) =>
    value != null &&
    typeof value === 'object' &&
    !(value instanceof RegExp) &&
    !(value instanceof Date) &&
    (value._bsontype === 'ObjectId' || typeof value.toHexString === 'function');

  const stringifyIds = (value) => {
    if (Array.isArray(value)) return value.map(stringifyIds);
    // Any ObjectId leaf (e.g. inside { $ne: ObjectId }) becomes its hex
    // string — mingo's cloneDeep would otherwise reduce it to {}.
    if (isObjectIdLike(value)) return value.toString();
    if (!isPlainObject(value)) return value;
    const out = {};
    for (const [key, val] of Object.entries(value)) {
      if (key === '_id' && val != null && !isPlainObject(val) && !Array.isArray(val)) {
        // Leaf _id value (ObjectId instance or string) -> hex string.
        out[key] = String(val);
      } else {
        // Operator objects ({ $ne: ObjectId }) and everything else:
        // recurse so nested ObjectIds become strings without destroying
        // the clause shape (String({$ne}) would yield "[object Object]").
        out[key] = stringifyIds(val);
      }
    }
    return out;
  };

  /**
   * Translate MongoDB-driver-style regex conditions into the shape mingo
   * evaluates: { $regex: /pat/i } -> { $regex: 'pat', $options: 'i' },
   * including inside $elemMatch. RegExp instances are left alone elsewhere
   * (plain { field: /pat/i } shorthand is handled by mingo natively).
   */
  const normalizeRegexClauses = (value) => {
    if (Array.isArray(value)) return value.map(normalizeRegexClauses);
    if (!isPlainObject(value)) return value;
    const out = {};
    for (const [key, val] of Object.entries(value)) {
      if (key === '$regex' && val instanceof RegExp) {
        out.$regex = val.source;
        if (val.flags) out.$options = val.flags;
      } else {
        out[key] = normalizeRegexClauses(val);
      }
    }
    return out;
  };

  const matchesQuery = (doc, query) =>
    new Query(normalizeRegexClauses(stringifyIds(query))).test({
      ...doc,
      _id: doc._id.toString(),
    });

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

  const findAllStored = (query) => [...store.values()].filter((doc) => matchesQuery(doc, query));

  // Apply a Mongoose-style projection string:
  //   '+password'          -> include the hidden password field
  //   '-email -role'       -> exclude these fields
  //   'fullName collegeName' (no sign) -> include only these fields
  const applyProjection = (data, projection) => {
    if (!projection) return data;
    const fields = String(projection).trim().split(/\s+/).filter(Boolean);
    const inclusions = fields.filter((f) => !f.startsWith('-') && !f.startsWith('+'));
    const exclusions = fields.filter((f) => f.startsWith('-')).map((f) => f.slice(1));
    const forceIncludes = fields.filter((f) => f.startsWith('+')).map((f) => f.slice(1));

    let result = { ...data };
    if (inclusions.length > 0) {
      const picked = {};
      for (const field of [...inclusions, '_id']) {
        if (field in result) picked[field] = result[field];
      }
      result = picked;
    }
    for (const field of exclusions) delete result[field];
    for (const field of forceIncludes) {
      if (field in data) result[field] = data[field];
    }
    return result;
  };

  const parseSort = (sort) => {
    // Accepts { createdAt: -1, _id: -1 } or 'createdAt' / '-createdAt'.
    if (typeof sort === 'string') {
      const desc = sort.startsWith('-');
      return [[sort.replace(/^[-+]/, ''), desc ? -1 : 1]];
    }
    return Object.entries(sort || {});
  };

  const applySort = (docs, sortSpec) => {
    const entries = parseSort(sortSpec);
    if (entries.length === 0) return docs;
    return [...docs].sort((a, b) => {
      for (const [field, direction] of entries) {
        const av = a[field];
        const bv = b[field];
        let cmp = 0;
        if (av instanceof Date || bv instanceof Date) {
          cmp = new Date(av).getTime() - new Date(bv).getTime();
        } else if (av < bv) cmp = -1;
        else if (av > bv) cmp = 1;
        if (cmp !== 0) return cmp * direction;
      }
      return 0;
    });
  };

  const hydrate = (stored, projection) => {
    if (!stored) return null;
    let data = snapshot(stored);
    const wantsPassword = String(projection || '').includes('+password');
    if (!wantsPassword) delete data.password;
    data = applyProjection(data, projection);
    // Hydrate the way Mongoose does for query results: an EXISTING
    // document (isNew=false), so save() emits a $set delta instead of a
    // full insert of this possibly-partial snapshot. Without this, a
    // profile save would insertOne() a password-less copy and clobber
    // the stored record.
    const doc = new User();
    doc.$isNew = false;
    doc.$set(data);
    doc.$__reset();
    return doc;
  };

  // Thenable stand-in for a Mongoose Query. `produce` receives an options
  // bag { projection, sort, skip, limit }; single-doc queries use it too.
  const makeQuery = (produce) => {
    const options = { projection: null, sort: null, skip: 0, limit: null };
    const query = {
      select(projection) {
        options.projection = projection;
        return query;
      },
      sort(spec) {
        options.sort = spec;
        return query;
      },
      skip(n) {
        options.skip = n;
        return query;
      },
      limit(n) {
        options.limit = n;
        return query;
      },
      then(onFulfilled, onRejected) {
        return Promise.resolve()
          .then(() => produce(options))
          .then(onFulfilled, onRejected);
      },
      catch(onRejected) {
        return query.then(undefined, onRejected);
      },
    };
    return query;
  };

  User.findOne = (query) =>
    makeQuery(({ projection }) => hydrate(findStored(query), projection));

  User.findById = (id) =>
    makeQuery(({ projection }) =>
      hydrate(findStored({ _id: id?.toString() }), projection)
    );

  User.find = (query) =>
    makeQuery(({ projection, sort, skip, limit }) => {
      let docs = findAllStored(query);
      docs = applySort(docs, sort);
      if (skip) docs = docs.slice(skip);
      if (limit != null) docs = docs.slice(0, limit);
      return docs.map((doc) => hydrate(doc, projection));
    });

  User.countDocuments = async (query = {}) => findAllStored(query).length;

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
    // MongoDB $set MERGES into the stored document — fields absent from the
    // delta (e.g. the password hash, unloaded by protect's query) survive.
    // Replacing the whole document here previously wiped the hash and
    // broke subsequent logins in tests.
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

  return { store };
};

export default installInMemoryUserDb;
