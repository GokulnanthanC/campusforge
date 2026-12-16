import { Query } from 'mingo';

/**
 * In-memory persistence for JoinRequest tests, supporting `.select()`,
 * nested `.populate({ path, select, populate })`, `.sort()`, `.skip()`,
 * `.limit()`, `countDocuments`, `deleteOne`, and `deleteMany`.
 */
export const installInMemoryJoinRequestDb = (JoinRequest, Project, User) => {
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
        (key === '_id' || key === 'project' || key === 'student') &&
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
    project: doc.project ? doc.project.toString() : doc.project,
    student: doc.student ? doc.student.toString() : doc.student,
  });

  const matchesQuery = (doc, query) =>
    new Query(stringifyIds(query)).test(toSerializableDoc(doc));

  const snapshot = (doc) => ({
    ...doc,
    _id: doc._id.toString(),
    project: doc.project ? doc.project.toString() : doc.project,
    student: doc.student ? doc.student.toString() : doc.student,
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

  const resolvePopulate = async (doc, spec) => {
    const path = typeof spec === 'string' ? spec : spec.path;
    const select = typeof spec === 'string' ? spec.select : spec.select;
    const nested = typeof spec === 'object' ? spec.populate : null;
    const raw = doc[path];
    if (!raw) return;

    if (path === 'student') {
      const user = await User.findById(raw).select(select);
      doc[path] = user ? user.toJSON() : null;
    } else if (path === 'project') {
      const proj = await Project.findById(raw);
      if (!proj) {
        doc[path] = null;
        return;
      }
      let projObj = applyProjection(proj.toJSON(), select);
      if (nested && nested.path === 'owner' && projObj.owner) {
        const owner = await User.findById(projObj.owner).select(nested.select);
        projObj.owner = owner ? owner.toJSON() : null;
      }
      doc[path] = projObj;
    }
  };

  const hydrate = (stored) => {
    if (!stored) return null;
    return JoinRequest.hydrate(snapshot(stored));
  };

  const makeQuery = (produce) => {
    const options = { projection: null, sort: null, skip: 0, limit: null, populates: [] };
    const query = {
      select(projection) {
        options.projection = projection;
        return query;
      },
      populate(pathOrSpec, select) {
        if (typeof pathOrSpec === 'string') {
          options.populates.push({ path: pathOrSpec, select });
        } else if (pathOrSpec && typeof pathOrSpec === 'object') {
          options.populates.push(pathOrSpec);
        }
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

  const finalizeDoc = async (doc, projection, populates) => {
    if (!doc) return null;
    if (populates.length === 0 && !projection) return doc;
    let obj = doc.toJSON();
    if (projection) obj = applyProjection(obj, projection);
    for (const pop of populates) {
      await resolvePopulate(obj, pop);
    }
    return obj;
  };

  JoinRequest.findOne = (query) =>
    makeQuery(async ({ projection, populates }) => {
      const doc = hydrate(findStored(query));
      return finalizeDoc(doc, projection, populates);
    });

  JoinRequest.findById = (id) =>
    makeQuery(async ({ projection, populates }) => {
      const doc = hydrate(findStored({ _id: id?.toString() }));
      return finalizeDoc(doc, projection, populates);
    });

  JoinRequest.find = (query = {}) =>
    makeQuery(async ({ projection, sort, skip, limit, populates }) => {
      let docs = findAllStored(query);
      docs = applySort(docs, sort);
      if (skip) docs = docs.slice(skip);
      if (limit != null) docs = docs.slice(0, limit);
      const hydrated = docs.map(hydrate);
      if (populates.length === 0 && !projection) return hydrated;
      return Promise.all(hydrated.map((doc) => finalizeDoc(doc, projection, populates)));
    });

  JoinRequest.countDocuments = async (query = {}) => findAllStored(query).length;

  JoinRequest.deleteOne = async (query) => {
    const found = findStored(query);
    if (!found) return { deletedCount: 0 };
    store.delete(found._id.toString());
    return { deletedCount: 1 };
  };

  JoinRequest.deleteMany = async (query = {}) => {
    const matches = findAllStored(query);
    for (const doc of matches) {
      store.delete(doc._id.toString());
    }
    return { deletedCount: matches.length };
  };

  const collection = JoinRequest.collection;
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

export default installInMemoryJoinRequestDb;
