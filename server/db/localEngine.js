import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, '../data');
const DB_FILE = path.join(DATA_DIR, 'school_db.json');

let store = { collections: {} };
const modelRegistry = new Map();

function ensureLoaded() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (fs.existsSync(DB_FILE)) {
    try {
      const raw = fs.readFileSync(DB_FILE, 'utf8');
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.collections === 'object') {
        store = parsed;
      }
    } catch {
      store = { collections: {} };
    }
  }
}

function persist() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpFile = `${DB_FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(store, null, 2), 'utf8');
  fs.renameSync(tmpFile, DB_FILE);
}

ensureLoaded();

function generateObjectId() {
  return crypto.randomBytes(12).toString('hex');
}

function getCollection(name) {
  if (!store.collections[name]) {
    store.collections[name] = [];
  }
  return store.collections[name];
}

function getByPath(obj, dotPath) {
  if (!obj || typeof dotPath !== 'string') return undefined;
  if (!dotPath.includes('.')) return obj[dotPath];
  const parts = dotPath.split('.');
  let cur = obj;
  for (const part of parts) {
    if (cur == null) return undefined;
    cur = cur[part];
  }
  return cur;
}

function setByPath(obj, dotPath, value) {
  const parts = dotPath.split('.');
  let cur = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    if (!cur[parts[i]] || typeof cur[parts[i]] !== 'object') {
      cur[parts[i]] = {};
    }
    cur = cur[parts[i]];
  }
  cur[parts[parts.length - 1]] = value;
}

function normalizeVal(v) {
  if (v && typeof v === 'object' && v._id) return String(v._id);
  if (v instanceof Date) return v.getTime();
  return v;
}

function valuesEqual(a, b) {
  const na = normalizeVal(a);
  const nb = normalizeVal(b);
  if (na === nb) return true;
  if (na != null && nb != null && String(na) === String(nb)) return true;
  return false;
}

function matchCondition(docVal, cond) {
  if (cond === null || typeof cond !== 'object' || cond instanceof Date || cond instanceof RegExp) {
    if (cond instanceof RegExp) {
      return typeof docVal === 'string' && cond.test(docVal);
    }
    if (Array.isArray(docVal)) {
      return docVal.some((item) => valuesEqual(item, cond));
    }
    return valuesEqual(docVal, cond);
  }

  if (cond._id) {
    return valuesEqual(docVal, cond._id);
  }

  for (const [op, opVal] of Object.entries(cond)) {
    if (op === '$in') {
      const list = Array.isArray(opVal) ? opVal : [];
      if (Array.isArray(docVal)) {
        if (!docVal.some((d) => list.some((x) => valuesEqual(d, x)))) return false;
      } else {
        if (!list.some((x) => valuesEqual(docVal, x))) return false;
      }
    } else if (op === '$nin') {
      const list = Array.isArray(opVal) ? opVal : [];
      if (Array.isArray(docVal)) {
        if (docVal.some((d) => list.some((x) => valuesEqual(d, x)))) return false;
      } else {
        if (list.some((x) => valuesEqual(docVal, x))) return false;
      }
    } else if (op === '$ne') {
      if (valuesEqual(docVal, opVal)) return false;
    } else if (op === '$gt') {
      if (!(normalizeVal(docVal) > normalizeVal(opVal))) return false;
    } else if (op === '$gte') {
      if (!(normalizeVal(docVal) >= normalizeVal(opVal))) return false;
    } else if (op === '$lt') {
      if (!(normalizeVal(docVal) < normalizeVal(opVal))) return false;
    } else if (op === '$lte') {
      if (!(normalizeVal(docVal) <= normalizeVal(opVal))) return false;
    } else if (op === '$exists') {
      const exists = docVal !== undefined;
      if (Boolean(opVal) !== exists) return false;
    } else if (op === '$regex') {
      const flags = cond.$options || 'i';
      const re = opVal instanceof RegExp ? opVal : new RegExp(opVal, flags);
      if (typeof docVal !== 'string' || !re.test(docVal)) return false;
    } else if (op === '$options') {
      continue;
    }
  }
  return true;
}

function matchesQuery(doc, query = {}) {
  if (!query || Object.keys(query).length === 0) return true;
  for (const [key, val] of Object.entries(query)) {
    if (key === '$or') {
      if (!Array.isArray(val) || !val.some((sub) => matchesQuery(doc, sub))) return false;
    } else if (key === '$and') {
      if (!Array.isArray(val) || !val.every((sub) => matchesQuery(doc, sub))) return false;
    } else {
      const docVal = getByPath(doc, key);
      if (!matchCondition(docVal, val)) return false;
    }
  }
  return true;
}

function applyDefaults(schemaDef, input) {
  const doc = { ...input };
  if (!doc._id) doc._id = generateObjectId();
  const now = new Date().toISOString();
  if (!doc.createdAt) doc.createdAt = now;
  doc.updatedAt = now;

  if (schemaDef && schemaDef.paths) {
    for (const [pathKey, schemaType] of Object.entries(schemaDef.paths)) {
      if (pathKey === '_id' || pathKey === '__v' || pathKey === 'createdAt' || pathKey === 'updatedAt') continue;
      if (pathKey.includes('.')) continue;
      if (doc[pathKey] === undefined && schemaType.defaultValue !== undefined) {
        doc[pathKey] =
          typeof schemaType.defaultValue === 'function'
            ? schemaType.defaultValue()
            : structuredClone(schemaType.defaultValue);
      }
    }
  }
  return doc;
}

function applySelect(doc, selectSpec) {
  if (!selectSpec || !doc) return doc;
  const fields = typeof selectSpec === 'string' ? selectSpec.trim().split(/\s+/) : [];
  if (fields.length === 0) return doc;
  const isExclusion = fields.every((f) => f.startsWith('-'));
  const copy = { ...doc };
  if (isExclusion) {
    for (const f of fields) {
      delete copy[f.slice(1)];
    }
    return copy;
  }
  const result = { _id: copy._id };
  for (const f of fields) {
    if (!f.startsWith('-') && copy[f] !== undefined) {
      result[f] = copy[f];
    }
  }
  return result;
}

function populateDoc(doc, populateList, schema) {
  if (!doc || populateList.length === 0) return doc;
  const clone = structuredClone(doc);
  for (const pop of populateList) {
    const field = typeof pop === 'string' ? pop : pop.path;
    const selectSpec = typeof pop === 'object' ? pop.select : undefined;
    const schemaPath = schema?.path?.(field);
    const refModelName =
      (typeof pop === 'object' && pop.model) ||
      schemaPath?.options?.ref ||
      schemaPath?.embeddedSchemaType?.options?.ref ||
      schemaPath?.caster?.options?.ref ||
      schemaPath?.options?.type?.[0]?.ref;
    if (!refModelName) continue;
    const refEntry = modelRegistry.get(refModelName);
    if (!refEntry) continue;
    const refCol = getCollection(refEntry.collectionName);
    const rawVal = clone[field];
    if (Array.isArray(rawVal)) {
      clone[field] = rawVal
        .map((id) => {
          const found = refCol.find((item) => valuesEqual(item._id, id));
          return found ? applySelect(structuredClone(found), selectSpec) : null;
        })
        .filter(Boolean);
    } else if (rawVal) {
      const found = refCol.find((item) => valuesEqual(item._id, rawVal));
      if (found) {
        clone[field] = applySelect(structuredClone(found), selectSpec);
      }
    }
  }
  return clone;
}

function attachDocMethods(collectionName, doc) {
  if (!doc) return null;
  const wrapped = structuredClone(doc);
  Object.defineProperty(wrapped, 'toObject', {
    enumerable: false,
    value: () => structuredClone(wrapped),
  });
  Object.defineProperty(wrapped, 'toJSON', {
    enumerable: false,
    value: () => {
      const out = {};
      for (const [k, v] of Object.entries(wrapped)) {
        out[k] = v;
      }
      return out;
    },
  });
  Object.defineProperty(wrapped, 'save', {
    enumerable: false,
    value: async () => {
      const col = getCollection(collectionName);
      const idx = col.findIndex((d) => valuesEqual(d._id, wrapped._id));
      const clean = {};
      for (const [k, v] of Object.entries(wrapped)) {
        clean[k] = v;
      }
      clean.updatedAt = new Date().toISOString();
      if (idx >= 0) {
        col[idx] = clean;
      } else {
        col.push(clean);
      }
      persist();
      return attachDocMethods(collectionName, clean);
    },
  });
  return wrapped;
}

class LocalQuery {
  constructor(collectionName, schema, executor) {
    this.collectionName = collectionName;
    this.schema = schema;
    this.executor = executor;
    this._populates = [];
    this._sort = null;
    this._limit = null;
    this._skip = 0;
    this._select = null;
    this._lean = false;
  }

  populate(pathOrObj, select) {
    if (Array.isArray(pathOrObj)) {
      pathOrObj.forEach((p) => this.populate(p));
    } else if (typeof pathOrObj === 'string') {
      this._populates.push({ path: pathOrObj, select });
    } else if (pathOrObj && typeof pathOrObj === 'object') {
      this._populates.push(pathOrObj);
    }
    return this;
  }

  sort(sortSpec) {
    this._sort = sortSpec;
    return this;
  }

  limit(n) {
    this._limit = n;
    return this;
  }

  skip(n) {
    this._skip = n;
    return this;
  }

  select(selectSpec) {
    this._select = selectSpec;
    return this;
  }

  lean() {
    this._lean = true;
    return this;
  }

  session() {
    return this;
  }

  async exec() {
    let result = await this.executor();
    if (Array.isArray(result)) {
      if (this._sort) {
        const entries =
          typeof this._sort === 'string'
            ? this._sort
                .trim()
                .split(/\s+/)
                .map((f) => (f.startsWith('-') ? [f.slice(1), -1] : [f, 1]))
            : Object.entries(this._sort);
        result = [...result].sort((a, b) => {
          for (const [field, dir] of entries) {
            const va = getByPath(a, field);
            const vb = getByPath(b, field);
            if (va === vb) continue;
            if (va == null) return 1;
            if (vb == null) return -1;
            return (va > vb ? 1 : -1) * (dir < 0 ? -1 : 1);
          }
          return 0;
        });
      }
      if (this._skip > 0) {
        result = result.slice(this._skip);
      }
      if (this._limit != null) {
        result = result.slice(0, this._limit);
      }
      result = result.map((d) => {
        let item = populateDoc(d, this._populates, this.schema);
        item = applySelect(item, this._select);
        return this._lean ? item : attachDocMethods(this.collectionName, item);
      });
      return result;
    }
    if (!result) return null;
    let item = populateDoc(result, this._populates, this.schema);
    item = applySelect(item, this._select);
    return this._lean ? item : attachDocMethods(this.collectionName, item);
  }

  then(resolve, reject) {
    return this.exec().then(resolve, reject);
  }
}

function applyUpdateOps(doc, update) {
  const next = structuredClone(doc);
  let hasOperators = false;
  for (const [k, v] of Object.entries(update)) {
    if (k === '$set') {
      hasOperators = true;
      for (const [sk, sv] of Object.entries(v)) {
        setByPath(next, sk, sv);
      }
    } else if (k === '$inc') {
      hasOperators = true;
      for (const [ik, iv] of Object.entries(v)) {
        const cur = Number(getByPath(next, ik) || 0);
        setByPath(next, ik, cur + Number(iv));
      }
    } else if (k === '$push') {
      hasOperators = true;
      for (const [pk, pv] of Object.entries(v)) {
        const cur = getByPath(next, pk);
        const arr = Array.isArray(cur) ? [...cur] : [];
        if (pv && typeof pv === 'object' && Array.isArray(pv.$each)) {
          arr.push(...pv.$each);
        } else {
          arr.push(pv);
        }
        setByPath(next, pk, arr);
      }
    } else if (k === '$addToSet') {
      hasOperators = true;
      for (const [ak, av] of Object.entries(v)) {
        const cur = getByPath(next, ak);
        const arr = Array.isArray(cur) ? [...cur] : [];
        if (!arr.some((item) => valuesEqual(item, av))) {
          arr.push(av);
        }
        setByPath(next, ak, arr);
      }
    }
  }
  if (!hasOperators) {
    for (const [k, v] of Object.entries(update)) {
      if (k !== '_id') next[k] = v;
    }
  }
  next.updatedAt = new Date().toISOString();
  return next;
}

export function createLocalModel(name, schema) {
  const collectionName = name.toLowerCase() + 's';
  modelRegistry.set(name, { collectionName, schema });

  const Model = {
    modelName: name,
    schema,

    find(query = {}) {
      return new LocalQuery(collectionName, schema, async () => {
        const col = getCollection(collectionName);
        return col.filter((d) => matchesQuery(d, query));
      });
    },

    findOne(query = {}) {
      return new LocalQuery(collectionName, schema, async () => {
        const col = getCollection(collectionName);
        return col.find((d) => matchesQuery(d, query)) || null;
      });
    },

    findById(id) {
      return new LocalQuery(collectionName, schema, async () => {
        if (!id) return null;
        const col = getCollection(collectionName);
        return col.find((d) => valuesEqual(d._id, id)) || null;
      });
    },

    async create(input) {
      const col = getCollection(collectionName);
      if (Array.isArray(input)) {
        const created = input.map((item) => {
          const doc = applyDefaults(schema, item);
          col.push(doc);
          return attachDocMethods(collectionName, doc);
        });
        persist();
        return created;
      }
      const doc = applyDefaults(schema, input);
      col.push(doc);
      persist();
      return attachDocMethods(collectionName, doc);
    },

    findByIdAndUpdate(id, update, options = {}) {
      return new LocalQuery(collectionName, schema, async () => {
        const col = getCollection(collectionName);
        const idx = col.findIndex((d) => valuesEqual(d._id, id));
        if (idx < 0) return null;
        const prev = col[idx];
        const next = applyUpdateOps(prev, update);
        col[idx] = next;
        persist();
        return options.new ? next : prev;
      });
    },

    findOneAndUpdate(query, update, options = {}) {
      return new LocalQuery(collectionName, schema, async () => {
        const col = getCollection(collectionName);
        const idx = col.findIndex((d) => matchesQuery(d, query));
        if (idx < 0) {
          if (options.upsert) {
            const base = {};
            for (const [k, v] of Object.entries(query)) {
              if (!k.startsWith('$') && (typeof v !== 'object' || v === null)) {
                base[k] = v;
              }
            }
            const created = applyDefaults(schema, applyUpdateOps(base, update));
            col.push(created);
            persist();
            return created;
          }
          return null;
        }
        const prev = col[idx];
        const next = applyUpdateOps(prev, update);
        col[idx] = next;
        persist();
        return options.new ? next : prev;
      });
    },

    async findByIdAndDelete(id) {
      const col = getCollection(collectionName);
      const idx = col.findIndex((d) => valuesEqual(d._id, id));
      if (idx < 0) return null;
      const [removed] = col.splice(idx, 1);
      persist();
      return removed;
    },

    async deleteOne(query = {}) {
      const col = getCollection(collectionName);
      const idx = col.findIndex((d) => matchesQuery(d, query));
      if (idx < 0) return { deletedCount: 0 };
      col.splice(idx, 1);
      persist();
      return { deletedCount: 1 };
    },

    async deleteMany(query = {}) {
      const col = getCollection(collectionName);
      const before = col.length;
      store.collections[collectionName] = col.filter((d) => !matchesQuery(d, query));
      const deletedCount = before - store.collections[collectionName].length;
      if (deletedCount > 0) persist();
      return { deletedCount };
    },

    async updateMany(query = {}, update = {}) {
      const col = getCollection(collectionName);
      let modifiedCount = 0;
      for (let i = 0; i < col.length; i++) {
        if (matchesQuery(col[i], query)) {
          col[i] = applyUpdateOps(col[i], update);
          modifiedCount++;
        }
      }
      if (modifiedCount > 0) persist();
      return { modifiedCount };
    },

    async countDocuments(query = {}) {
      const col = getCollection(collectionName);
      return col.filter((d) => matchesQuery(d, query)).length;
    },
  };

  return Model;
}

export function resetLocalDatabase() {
  store = { collections: {} };
  persist();
}
