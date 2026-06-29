const store = new Map();

const getCached = (key, ttlMs, loader) => {
  const hit = store.get(key);
  if (hit && Date.now() < hit.expiresAt) {
    return Promise.resolve(hit.value);
  }
  return loader().then((value) => {
    store.set(key, { value, expiresAt: Date.now() + ttlMs });
    return value;
  });
};

const clearCached = (key) => store.delete(key);

module.exports = { getCached, clearCached };
