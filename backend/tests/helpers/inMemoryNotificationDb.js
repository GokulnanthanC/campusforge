import { Query } from 'mingo';

/**
 * In-memory persistence for Notification tests, supporting `.populate()`,
 * `.sort()`, `.skip()`, `.limit()`, `countDocuments`, `updateMany`,
 * `deleteOne`, and `deleteMany`.
 */
export const installInMemoryNotificationDb = (Notification, Project) => {
  const store = new Map();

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
    if (isObjectIdLike(value)) return value.toString();
    if (!isPlainObject(value)) return value;
    const out = {};
    for (const [key, val] of Object.entries(value)) {
      if (
        (key === '_id' ||
          key === 'recipient' ||
          key === 'relatedProject' ||
          key === 'relatedRequest' ||
          key === 'relatedTask') &&
        val != null &&
        !isPlainObject(val) &&
        !Array.isArray(val)
      ) {
        out[key] = String(val);
      } else {
        out[key] = stringifyIds(val);
      }
    }
    return out;
  };

  const toSerializableDoc = (doc) => ({
    ...doc,
    _id: doc._id.toString(),
    recipient: doc.recipient ? doc.recipient.toString() : doc.recipient,
    relatedProject: doc.relatedProject ? doc.relatedProject.toString() : null,
    relatedRequest: doc.relatedRequest ? doc.relatedRequest.toString() : null,
    relatedTask: doc.relatedTask ? doc.relatedTask.toString() : null,
  });

  const matchesQuery = (doc, query) =>
    new Query(stringifyIds(query)).test(toSerializableDoc(doc));

  const snapshot = (doc) => ({
    ...doc,
    _id: doc._id.toString(),
    recipient: doc.recipient ? doc.recipient.toString() : doc.recipient,
    relatedProject: doc.relatedProject ? doc.relatedProject.toString() : null,
    relatedRequest: doc.relatedRequest ? doc.relatedRequest.toString() : null,
    relatedTask: doc.relatedTask ? doc.relatedTask.toString() : null,
  });

  const findStored = (query) => {
    for (const doc of store.values()) {
      if (matchesQuery(doc, query)) return doc;
    }
    return null;
  };

  const findAllStored = (query) => [...store.values()].filter((doc) => matchesQuery(doc, query));

  const applyProjection = (data, projection) => {
    if (!projection) return data;
    const fields = String(projection).trim().split(/\s+/).filter(Boolean);
    const inclusions = fields.filter((f) => !f.startsWith('-') && !f.startsWith('+'));
    const exclusions = fields.filter((f) => f.startsWith('-')).map((f) => f.slice(1));
    let result = { ...data };
    if (inclusions.length > 0) {
      const picked = {};
      for (const field of [...inclusions, '_id']) {
        if (field in result) picked[field] = result[field];
      }
      result = picked;
    }
    for (const field of exclusions) delete result[field];
    return result;
  };

  const parseSort = (sort) => {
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

  const applyPopulates = async (doc, populates) => {
    if (!doc || populates.length === 0) return doc;
    const base = doc.toJSON();
    for (const { path, select } of populates) {
      const raw = base[path];
      if (!raw) {
        base[path] = null;
        continue;
      }
      if (path === 'relatedProject' && Project) {
        const proj = await Project.findById(raw);
        base[path] = proj ? applyProjection(proj.toJSON(), select) : null;
      }
    }
    return base;
  };

  const hydrate = (stored) => {
    if (!stored) return null;
    return Notification.hydrate(snapshot(stored));
  };

  const makeQuery = (produce) => {
    const options = { sort: null, skip: 0, limit: null, populates: [] };
    const query = {
      populate(path, select) {
        options.populates.push({ path, select });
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

  Notification.findOne = (query) =>
    makeQuery(async ({ populates }) => {
      const doc = hydrate(findStored(query));
      return populates.length ? applyPopulates(doc, populates) : doc;
    });

  Notification.findById = (id) =>
    makeQuery(async ({ populates }) => {
      const doc = hydrate(findStored({ _id: id?.toString() }));
      return populates.length ? applyPopulates(doc, populates) : doc;
    });

  Notification.find = (query = {}) =>
    makeQuery(async ({ sort, skip, limit, populates }) => {
      let docs = findAllStored(query);
      docs = applySort(docs, sort);
      if (skip) docs = docs.slice(skip);
      if (limit != null) docs = docs.slice(0, limit);
      const hydrated = docs.map(hydrate);
      if (populates.length === 0) return hydrated;
      return Promise.all(hydrated.map((doc) => applyPopulates(doc, populates)));
    });

  Notification.countDocuments = async (query = {}) => findAllStored(query).length;

  Notification.updateMany = async (query = {}, update = {}) => {
    const matches = findAllStored(query);
    let modifiedCount = 0;
    for (const found of matches) {
      const next = { ...found };
      for (const [path, value] of Object.entries(update.$set || {})) {
        next[path] = value;
      }
      store.set(found._id.toString(), snapshot(next));
      modifiedCount += 1;
    }
    return { acknowledged: true, matchedCount: matches.length, modifiedCount };
  };

  Notification.deleteOne = async (query) => {
    const found = findStored(query);
    if (!found) return { deletedCount: 0 };
    store.delete(found._id.toString());
    return { deletedCount: 1 };
  };

  Notification.deleteMany = async (query = {}) => {
    const matches = findAllStored(query);
    for (const doc of matches) {
      store.delete(doc._id.toString());
    }
    return { deletedCount: matches.length };
  };

  const collection = Notification.collection;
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
    store.set(found._id.toString(), snapshot(next));
    return { acknowledged: true, matchedCount: 1, modifiedCount: 1 };
  };

  return { store };
};

export default installInMemoryNotificationDb;
