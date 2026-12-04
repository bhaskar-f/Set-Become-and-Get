// Keeps answers that are the same for every visitor. A recent answer is returned at once;
// an older one is still returned at once while a new one is fetched for the next visitor.
function staleWhileRevalidate({ freshMs, staleMs, maxEntries = 100, now = Date.now }) {
  const entries = new Map();
  const load = (key, loader) => {
    const entry = entries.get(key) || {};
    if (!entry.pending) {
      entry.pending = Promise.resolve()
        .then(loader)
        .then((value) => {
          Object.assign(entry, { value, at: now(), pending: null });
          return value;
        })
        .catch((error) => {
          entry.pending = null;
          if (entry.at === undefined) entries.delete(key);
          throw error;
        });
      entries.delete(key);
      entries.set(key, entry);
      if (entries.size > maxEntries) entries.delete(entries.keys().next().value);
    }
    return entry.pending;
  };
  return (key, loader) => {
    const entry = entries.get(key);
    const age = entry && entry.at !== undefined ? now() - entry.at : Infinity;
    if (age < freshMs) return Promise.resolve(entry.value);
    if (age < staleMs) {
      load(key, loader).catch(() => {});
      return Promise.resolve(entry.value);
    }
    return load(key, loader);
  };
}
module.exports = { staleWhileRevalidate };
