const test = require('node:test');
const assert = require('node:assert/strict');
const PN = require('../lib/records.js');

const q = { exact: 'x', prefix: '', suffix: '' };
const base = () => PN.newRecord('https://a.com', 'T', 1);

test('normalizeUrl drops hash and tracking params, keeps others', () => {
  assert.equal(PN.normalizeUrl('https://a.com/p?id=1&utm_source=x&fbclid=2&gclid=3#top'), 'https://a.com/p?id=1');
});

test('normalizeUrl makes URLs that differ only by hash equal', () => {
  assert.equal(PN.normalizeUrl('https://a.com/p#a'), PN.normalizeUrl('https://a.com/p#b'));
});

test('newRecord has the documented shape', () => {
  assert.deepEqual(PN.newRecord('https://a.com/p#h', 'T', 5), {
    url: 'https://a.com/p', title: 'T', savedAt: 5, updatedAt: 5,
    snapshot: null, pageNote: '', highlights: [],
  });
});

test('addHighlight with text creates one thought and leaves input unchanged', () => {
  const r = base();
  const r2 = PN.addHighlight(r, { quote: q, text: 'hello' }, 9, 'h1', 't1');
  assert.notEqual(r2, r);
  assert.equal(r.highlights.length, 0);
  assert.deepEqual(r2.highlights, [{ id: 'h1', quote: q, createdAt: 9, thoughts: [{ id: 't1', text: 'hello', createdAt: 9 }] }]);
  assert.equal(r2.updatedAt, 9);
});

test('addHighlight with empty text creates a plain highlight with no thoughts', () => {
  const r2 = PN.addHighlight(base(), { quote: q, text: '' }, 9, 'h1', 't1');
  assert.deepEqual(r2.highlights[0].thoughts, []);
});

test('addThought appends to the right highlight only', () => {
  let r = PN.addHighlight(base(), { quote: q, text: 'a' }, 2, 'h1', 't1');
  r = PN.addHighlight(r, { quote: q, text: 'b' }, 3, 'h2', 't2');
  const r2 = PN.addThought(r, 'h1', 'second', 7, 't3');
  assert.deepEqual(r2.highlights[0].thoughts.map(t => t.text), ['a', 'second']);
  assert.deepEqual(r2.highlights[1].thoughts.map(t => t.text), ['b']);
  assert.equal(r.highlights[0].thoughts.length, 1);
  assert.equal(r2.updatedAt, 7);
});

test('updateThought changes only that thought', () => {
  let r = PN.addHighlight(base(), { quote: q, text: 'a' }, 2, 'h1', 't1');
  r = PN.addThought(r, 'h1', 'b', 3, 't2');
  const r2 = PN.updateThought(r, 'h1', 't1', 'edited', 8);
  assert.deepEqual(r2.highlights[0].thoughts.map(t => t.text), ['edited', 'b']);
  assert.equal(r.highlights[0].thoughts[0].text, 'a');
  assert.equal(r2.updatedAt, 8);
});

test('removeThought removes one thought and leaves a plain highlight when it was the last', () => {
  const r = PN.addHighlight(base(), { quote: q, text: 'a' }, 2, 'h1', 't1');
  const r2 = PN.removeThought(r, 'h1', 't1', 4);
  assert.equal(r2.highlights.length, 1);
  assert.deepEqual(r2.highlights[0].thoughts, []);
});

test('unknown highlight or thought ids change nothing', () => {
  const r = PN.addHighlight(base(), { quote: q, text: 'a' }, 2, 'h1', 't1');
  assert.deepEqual(PN.updateThought(r, 'zzz', 't1', 'x', 5).highlights, r.highlights);
  assert.deepEqual(PN.updateThought(r, 'h1', 'zzz', 'x', 5).highlights, r.highlights);
  assert.deepEqual(PN.removeThought(r, 'h1', 'zzz', 5).highlights, r.highlights);
  assert.deepEqual(PN.addThought(r, 'zzz', 'x', 5, 't9').highlights, r.highlights);
});

test('removeHighlight removes by id and ignores unknown ids', () => {
  const r = PN.addHighlight(base(), { quote: q, text: 'a' }, 2, 'a', 't1');
  assert.equal(PN.removeHighlight(r, 'a', 4).highlights.length, 0);
  assert.equal(PN.removeHighlight(r, 'zzz', 4).highlights.length, 1);
});

test('setPageNote and setSnapshot return updated copies', () => {
  const r = base();
  const snap = { title: 'T', byline: null, html: '<p>hi</p>', text: 'hi' };
  assert.equal(PN.setPageNote(r, 'note', 3).pageNote, 'note');
  assert.equal(r.pageNote, '');
  assert.deepEqual(PN.setSnapshot(r, snap, 3).snapshot, snap);
  assert.equal(r.snapshot, null);
});

test('hoverText joins thoughts with a blank line, empty when none', () => {
  let r = PN.addHighlight(base(), { quote: q, text: 'one' }, 2, 'h1', 't1');
  r = PN.addThought(r, 'h1', 'two', 3, 't2');
  assert.equal(PN.hoverText(r.highlights[0]), 'one\n\ntwo');
  assert.equal(PN.hoverText({ thoughts: [] }), '');
});

test('migrateRecord turns a legacy note into the first thought and drops note', () => {
  const legacy = { ...base(), highlights: [
    { id: 'h1', quote: q, note: 'old note', createdAt: 5 },
    { id: 'h2', quote: q, note: '', createdAt: 6 },
  ] };
  const m = PN.migrateRecord(legacy);
  assert.deepEqual(m.highlights[0].thoughts, [{ id: 'legacy-h1', text: 'old note', createdAt: 5 }]);
  assert.equal('note' in m.highlights[0], false);
  assert.deepEqual(m.highlights[1].thoughts, []);
});

test('migrateRecord leaves a new-shape record unchanged', () => {
  const r = PN.addHighlight(base(), { quote: q, text: 'a' }, 2, 'h1', 't1');
  assert.deepEqual(PN.migrateRecord(r), r);
});

test('pageEnabled: an explicit setting wins over saved data', () => {
  const withData = PN.addHighlight(base(), { quote: q, text: 'a' }, 2, 'h1', 't1');
  assert.equal(PN.pageEnabled('on', null), true);
  assert.equal(PN.pageEnabled('off', withData), false);
});

test('pageEnabled: with no setting, a page is off unless it already has highlights or a page note', () => {
  const withHighlight = PN.addHighlight(base(), { quote: q, text: '' }, 2, 'h1', 't1');
  const withNote = PN.setPageNote(base(), 'my note', 2);
  const snapshotOnly = PN.setSnapshot(base(), { title: 'T', byline: null, html: '', text: 'x' }, 2);
  assert.equal(PN.pageEnabled(null, null), false);
  assert.equal(PN.pageEnabled(undefined, base()), false);
  assert.equal(PN.pageEnabled(null, snapshotOnly), false);
  assert.equal(PN.pageEnabled(null, withHighlight), true);
  assert.equal(PN.pageEnabled(null, withNote), true);
});

test('searchRecords matches thought text, highlight, snapshot, title; case-insensitive; newest first', () => {
  let a = PN.newRecord('https://a.com', 'Alpha', 1);
  a = PN.addHighlight(a, { quote: { exact: 'Quantum leap', prefix: '', suffix: '' }, text: 'mynote' }, 10, 'h', 't');
  let b = PN.newRecord('https://b.com', 'Beta', 1);
  b = PN.setSnapshot(b, { title: 'Beta', byline: null, html: '', text: 'about quantum things' }, 20);
  const c = PN.newRecord('https://c.com', 'Gamma', 30);
  const all = [a, b, c];
  assert.deepEqual(PN.searchRecords(all, 'QUANTUM').map(r => r.title), ['Beta', 'Alpha']);
  assert.deepEqual(PN.searchRecords(all, 'mynote').map(r => r.title), ['Alpha']);
  assert.deepEqual(PN.searchRecords(all, 'gamma').map(r => r.title), ['Gamma']);
  assert.deepEqual(PN.searchRecords(all, '').map(r => r.title), ['Gamma', 'Beta', 'Alpha']);
});
