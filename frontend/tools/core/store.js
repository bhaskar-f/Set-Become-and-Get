/* My documents: files the user chooses to keep, stored in this browser's IndexedDB.
   Nothing here is uploaded or synced. Clearing the browser's site data, or "Erase everything" on
   the tools page, removes it all. When the tools move to tools.setbget.in this storage will not
   follow on its own (a different address is a different store), so that move needs a hand-over. */
(() => {
  const NAME = "setbget-tools";
  const STORE = "documents";
  const KINDS = ["photo", "signature", "thumb", "document"];
  let opening = null;

  function open() {
    if (typeof indexedDB === "undefined") return Promise.reject(new Error("indexeddb-unavailable"));
    if (!opening) {
      opening = new Promise((resolve, reject) => {
        const request = indexedDB.open(NAME, 1);
        request.onupgradeneeded = () => {
          const store = request.result.createObjectStore(STORE, { keyPath: "id" });
          store.createIndex("added", "added");
        };
        request.onsuccess = () => {
          const db = request.result;
          db.onversionchange = () => { db.close(); opening = null; };
          resolve(db);
        };
        request.onerror = () => { opening = null; reject(request.error); };
        request.onblocked = () => { opening = null; reject(new Error("indexeddb-blocked")); };
      });
    }
    return opening;
  }

  function run(mode, work) {
    return open().then((db) => new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE, mode);
      const request = work(transaction.objectStore(STORE));
      let result;
      if (request) request.onsuccess = () => { result = request.result; };
      transaction.oncomplete = () => resolve(result);
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error || new Error("aborted"));
    }));
  }

  const changed = () => document.dispatchEvent(new CustomEvent("setbget:documents"));
  const newId = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`);

  async function add(blob, { name = "file", kind = "document", source = "" } = {}) {
    const record = {
      id: newId(),
      name: String(name).slice(0, 200) || "file",
      type: blob.type || "application/octet-stream",
      size: blob.size,
      kind: KINDS.includes(kind) ? kind : "document",
      source: String(source).slice(0, 60),
      added: Date.now(),
      blob,
    };
    await run("readwrite", (store) => store.put(record));
    // Ask the browser not to clear these files when space runs low. It may still say no.
    navigator.storage?.persist?.().catch(() => {});
    changed();
    return record;
  }
  async function list() {
    const records = (await run("readonly", (store) => store.getAll())) || [];
    return records.sort((a, b) => b.added - a.added);
  }
  const get = (id) => run("readonly", (store) => store.get(id));
  async function remove(id) { await run("readwrite", (store) => store.delete(id)); changed(); }
  async function rename(id, name) {
    const record = await get(id);
    if (!record) return;
    record.name = String(name).slice(0, 200) || record.name;
    await run("readwrite", (store) => store.put(record));
    changed();
  }
  async function clear() { await run("readwrite", (store) => store.clear()); changed(); }
  async function usage() {
    const records = await list();
    const used = records.reduce((total, record) => total + record.size, 0);
    let quota = null;
    try { quota = (await navigator.storage?.estimate?.())?.quota ?? null; } catch { /* not supported */ }
    return { count: records.length, used, quota };
  }

  window.SetBGetDocuments = { KINDS, add, list, get, remove, rename, clear, usage };
})();
