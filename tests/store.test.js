const test = require('node:test');
const assert = require('node:assert/strict');
require('../lib/records.js');
const PN = require('../lib/store.js');
const R = require('../lib/records.js');

function fakeArea(initial = {}) {
  const data = { ...initial };
  return {
    data,
    async get(key) {
      if (key === null || key === undefined) return { ...data };
      return key in data ? { [key]: data[key] } : {};
    },
    async set(obj) { Object.assign(data, obj); },
    async remove(key) { for (const k of [].concat(key)) delete data[k]; },
  };
}

test('put then get round-trips a record', async () => {
  const store = PN.createStore(fakeArea());
  const r = R.newRecord('https://a.com/p', 'T', 1);
  await store.put(r);
  assert.deepEqual(await store.get('https://a.com/p'), r);
});

test('get of an unknown URL returns null', async () => {
  assert.equal(await PN.createStore(fakeArea()).get('https://nope.com'), null);
});

test('get finds a record when asked with a #hash URL', async () => {
  const store = PN.createStore(fakeArea());
  await store.put(R.newRecord('https://a.com/p', 'T', 1));
  assert.equal((await store.get('https://a.com/p#section')).title, 'T');
});

test('list returns only records, ignoring other keys', async () => {
  const store = PN.createStore(fakeArea({ 'settings': { x: 1 } }));
  await store.put(R.newRecord('https://a.com', 'A', 1));
  await store.put(R.newRecord('https://b.com', 'B', 2));
  assert.deepEqual((await store.list()).map(r => r.title).sort(), ['A', 'B']);
});

test('remove deletes the record', async () => {
  const store = PN.createStore(fakeArea());
  await store.put(R.newRecord('https://a.com', 'A', 1));
  await store.remove('https://a.com#x');
  assert.equal(await store.get('https://a.com'), null);
});

test('get and list migrate a legacy record saved with a single note', async () => {
  const legacy = { ...R.newRecord('https://a.com/p', 'T', 1), highlights: [
    { id: 'h1', quote: { exact: 'x', prefix: '', suffix: '' }, note: 'old', createdAt: 2 },
  ] };
  const store = PN.createStore(fakeArea({ 'rec:https://a.com/p': legacy }));
  const got = await store.get('https://a.com/p');
  assert.deepEqual(got.highlights[0].thoughts.map(t => t.text), ['old']);
  assert.equal('note' in got.highlights[0], false);
  assert.deepEqual((await store.list())[0].highlights[0].thoughts.map(t => t.text), ['old']);
});

test('getSetting is null until set, and setSetting round-trips per page (hash ignored)', async () => {
  const store = PN.createStore(fakeArea());
  assert.equal(await store.getSetting('https://a.com/p'), null);
  await store.setSetting('https://a.com/p#top', 'on');
  assert.equal(await store.getSetting('https://a.com/p'), 'on');
  assert.equal(await store.getSetting('https://a.com/other'), null);
  await store.setSetting('https://a.com/p', 'off');
  assert.equal(await store.getSetting('https://a.com/p'), 'off');
});

test('settings are not listed as records, and remove clears the record and its setting', async () => {
  const store = PN.createStore(fakeArea());
  await store.put(R.newRecord('https://a.com/p', 'A', 1));
  await store.setSetting('https://a.com/p', 'on');
  assert.equal((await store.list()).length, 1);
  await store.remove('https://a.com/p');
  assert.equal(await store.get('https://a.com/p'), null);
  assert.equal(await store.getSetting('https://a.com/p'), null);
});

test('setSetting rejects with the storage error when set fails', async () => {
  const area = fakeArea();
  const boom = new Error('QUOTA_BYTES exceeded');
  area.set = async () => { throw boom; };
  await assert.rejects(PN.createStore(area).setSetting('https://a.com', 'on'), boom);
});

test('put rejects with the storage error when set fails', async () => {
  const area = fakeArea();
  const boom = new Error('QUOTA_BYTES exceeded');
  area.set = async () => { throw boom; };
  await assert.rejects(PN.createStore(area).put(R.newRecord('https://a.com', 'A', 1)), boom);
});
