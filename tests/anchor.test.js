const test = require('node:test');
const assert = require('node:assert/strict');
const PN = require('../lib/anchor.js');

test('makeQuote returns exact text with context on both sides', () => {
  assert.deepEqual(PN.makeQuote('abcdefghij', 3, 6, 2), { exact: 'def', prefix: 'bc', suffix: 'gh' });
});

test('makeQuote clamps context at the text edges', () => {
  assert.deepEqual(PN.makeQuote('abc', 0, 1, 5), { exact: 'a', prefix: '', suffix: 'bc' });
});

test('findQuote returns offsets of a unique match', () => {
  const text = 'hello brave new world';
  const q = PN.makeQuote(text, 6, 11);
  assert.deepEqual(PN.findQuote(text, q), { start: 6, end: 11 });
});

test('findQuote picks the occurrence the user selected when text repeats', () => {
  const text = 'the cat sat. the cat ran.';
  const second = text.indexOf('the cat', 1);
  const q = PN.makeQuote(text, second, second + 7);
  assert.deepEqual(PN.findQuote(text, q), { start: second, end: second + 7 });
});

test('findQuote picks the first occurrence when selected one was the first', () => {
  const text = 'the cat sat. the cat ran.';
  const q = PN.makeQuote(text, 0, 7);
  assert.deepEqual(PN.findQuote(text, q), { start: 0, end: 7 });
});

test('findQuote returns null when the exact text is gone', () => {
  const q = PN.makeQuote('hello brave world', 6, 11);
  assert.equal(PN.findQuote('hello different world', q), null);
});

test('findQuote still finds a unique exact when surrounding words changed', () => {
  const q = PN.makeQuote('aaa unique bbb', 4, 10, 3);
  assert.deepEqual(PN.findQuote('zzz unique yyy', q), { start: 4, end: 10 });
});
