const test = require('node:test');
const assert = require('node:assert/strict');
const { migrateJobSourceIndex } = require('./atlasSearch');

function fakeCollection(indexes) {
  const calls = [];
  return {
    calls,
    async indexes() { return indexes; },
    async dropIndex(name) { calls.push(['drop', name]); },
    async createIndex(keys, options) { calls.push(['create', keys, options]); },
  };
}

test('replaces the old sparse source index with a partial one', async () => {
  const collection = fakeCollection([{ name: 'source_1_sourceExternalId_1', unique: true, sparse: true }]);
  assert.equal(await migrateJobSourceIndex(collection), true);
  assert.deepEqual(collection.calls[0], ['drop', 'source_1_sourceExternalId_1']);
  assert.deepEqual(collection.calls[1][2].partialFilterExpression, { sourceExternalId: { $type: 'string' } });
});

test('leaves an already migrated index alone', async () => {
  const collection = fakeCollection([{ name: 'source_1_sourceExternalId_1', partialFilterExpression: { sourceExternalId: { $type: 'string' } } }]);
  assert.equal(await migrateJobSourceIndex(collection), false);
  assert.equal(collection.calls.length, 0);
});
