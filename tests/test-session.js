/*
 * Tests de la file de session : cartes dues d'abord, puis nouvelles cartes
 * avec limite configurable.
 * Exécution : node tests/test-session.js
 */
'use strict';
const assert = require('node:assert/strict');
const { splitSession } = require('../flashcards-core.js');

let passed = 0;
function test(name, fn) {
  try {
    fn();
    passed++;
    console.log('ok - ' + name);
  } catch (err) {
    console.error('ÉCHEC - ' + name);
    console.error(err.message);
    process.exitCode = 1;
  }
}

const NOW = 1700000000000;
function carte(id, due, reps, interval) {
  return { id, question: 'Q' + id, answer: 'R', due, reps, interval, ease: 2.5 };
}

// Cas 1 : une carte due et une carte jamais vue
test('cartes dues séparées des nouvelles', () => {
  const cards = [carte('a', NOW - 1000, 1, 1), carte('b', NOW + 999999, 0, 0)];
  const s = splitSession(cards, NOW, 10);
  assert.deepEqual(s.due.map((c) => c.id), ['a']);
  assert.deepEqual(s.nouvelles.map((c) => c.id), ['b']);
});

// Cas 2 : la limite de nouvelles cartes est respectée
test('limite de nouvelles cartes configurable', () => {
  const cards = [carte('n1', NOW + 1, 0, 0), carte('n2', NOW + 2, 0, 0), carte('n3', NOW + 3, 0, 0)];
  assert.equal(splitSession(cards, NOW, 2).nouvelles.length, 2);
  assert.equal(splitSession(cards, NOW, 0).nouvelles.length, 0);
  assert.equal(splitSession(cards, NOW, 99).nouvelles.length, 3);
});

// Cas 3 : une carte revue mais pas encore due n'est PAS une « nouvelle »
test('carte déjà revue (reps>0) non comptée comme nouvelle', () => {
  const cards = [carte('x', NOW + 999999, 1, 1)];
  const s = splitSession(cards, NOW, 10);
  assert.equal(s.due.length, 0);
  assert.equal(s.nouvelles.length, 0);
});

// Cas 4 : les dues sont triées par échéance croissante
test('cartes dues triées par échéance', () => {
  const cards = [carte('b', NOW - 10, 1, 1), carte('a', NOW - 500, 1, 1)];
  const s = splitSession(cards, NOW, 10);
  assert.deepEqual(s.due.map((c) => c.id), ['a', 'b']);
});

console.log(passed + ' tests réussis');
