import { Query } from 'mingo';

/**
 * In-memory persistence for Project tests, mirroring inMemoryUserDb.js
 * with support for `.populate(path, select)`, sorting (including dates
 * and case-insensitive/lexicographic fields), skip/limit, and deleteOne.
 */
export const installInMemoryProjectDb = (Project, User) => {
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
      if ((key === '_id' || key === 'owner') && val != null && !isPlainObject(val) && !Array.isArray(val)) {
        out[key] = String(val);
      } else {
        out[key] = stringifyIds(val);
      }
    }
    return out;
  };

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

  const toSerializableDoc = (doc) => ({
    ...doc,
    _id: doc._id.toString(),
    owner: doc.owner ? doc.owner.toString() : doc.owner,
    teamMembers: (doc.teamMembers || []).map((id) => id.toString()),
  });

  const matchesQuery = (doc, query) =>
    new Query(normalizeRegexClauses(stringifyIds(query))).test(toSerializableDoc(doc));

  const snapshot = (doc) => ({
    ...doc,
    _id: doc._id.toString(),
    owner: doc.owner ? doc.owner.toString() : doc.owner,
    requiredSkills: [...(doc.requiredSkills || [])],
    techStack: [...(doc.techStack || [])],
    teamMembers: (doc.teamMembers || []).map((id) => id.toString()),
  });

  const findStored = (query) => {
    for (const doc of store.values()) {
      if (matchesQuery(doc, query)) return doc;
    }
    return null;
  };

  const findAllStored = (query) => [...store.values()].filter((doc) => matchesQuery(doc, query));

  const parseSort = (sort) => {
    if (typeof sort === 'string') {
      const desc = sort.startsWith('-');
      return [[sort.replace(/^[-+]/, ''), desc ? -1 : 1]];
    }
    return Object.entries(sort || {});
  };

  const compareValues = (av, bv) => {
    // Match MongoDB BSON sort order: null/undefined < Date/String/Number
    const aNull = av === null || av === undefined;
    const bNull = bv === null || bv === undefined;
    if (aNull && bNull) return 0;
    if (aNull) return -1;
    if (bNull) return 1;
    if (av instanceof Date || bv instanceof Date) {
      return new Date(av).getTime() - new Date(bv).getTime();
    }
    if (av < bv) return -1;
    if (av > bv) return 1;
    return 0;
  };

  const applySort = (docs, sortSpec) => {
    const entries = parseSort(sortSpec);
    if (entries.length === 0) return docs;
    return [...docs].sort((a, b) => {
      for (const [field, direction] of entries) {
        const cmp = compareValues(a[field], b[field]);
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
      if (Array.isArray(raw)) {
        const resolved = await Promise.all(
          raw.map(async (id) => {
            const found = await User.findById(id).select(select);
            return found ? found.toJSON() : null;
          })
        );
        base[path] = resolved.filter(Boolean);
      } else if (raw) {
        const found = await User.findById(raw).select(select);
        base[path] = found ? found.toJSON() : null;
      }
    }
    return base;
  };

  const hydrate = (stored) => {
    if (!stored) return null;
    return Project.hydrate(snapshot(stored));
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

  Project.findOne = (query) =>
    makeQuery(async ({ populates }) => {
      const doc = hydrate(findStored(query));
      return populates.length ? applyPopulates(doc, populates) : doc;
    });

  Project.findById = (id) =>
    makeQuery(async ({ populates }) => {
      const doc = hydrate(findStored({ _id: id?.toString() }));
      return populates.length ? applyPopulates(doc, populates) : doc;
    });

  Project.find = (query = {}) =>
    makeQuery(async ({ sort, skip, limit, populates }) => {
      let docs = findAllStored(query);
      docs = applySort(docs, sort);
      if (skip) docs = docs.slice(skip);
      if (limit != null) docs = docs.slice(0, limit);
      const hydrated = docs.map(hydrate);
      if (populates.length === 0) return hydrated;
      return Promise.all(hydrated.map((doc) => applyPopulates(doc, populates)));
    });

  Project.countDocuments = async (query = {}) => findAllStored(query).length;

  Project.deleteOne = async (query) => {
    const found = findStored(query);
    if (!found) return { deletedCount: 0 };
    store.delete(found._id.toString());
    return { deletedCount: 1 };
  };

  const collection = Project.collection;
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

export default installInMemoryProjectDb;
