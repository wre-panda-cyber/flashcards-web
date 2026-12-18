/*
 * Tests de l'export CSV compatible Anki.
 * Exécution : node tests/test-csv.js
 */
'use strict';
const assert = require('node:assert/strict');
const { toCsv } = require('../flashcards-core.js');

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

// Cas 1 : en-tête avec séparateur tabulation
test('en-tête « Question<TAB>Réponse »', () => {
  const csv = toCsv([{ question: 'Q1', answer: 'R1' }]);
  assert.ok(csv.startsWith('Question\tRéponse\tSource\r\n'));
});

// Cas 2 : une ligne par carte, champs entre guillemets, CRLF
test('format des lignes en CRLF avec champs cités', () => {
  const csv = toCsv([
    { question: 'Capitale ?', answer: 'Paris' },
    { question: 'Port SSH ?', answer: '22' }
  ]);
  const lines = csv.split('\r\n');
  assert.equal(lines[0], 'Question\tRéponse\tSource');
  assert.equal(lines[1], '"Capitale ?"\t"Paris"\t""');
  assert.equal(lines[2], '"Port SSH ?"\t"22"\t""');
  assert.equal(lines[3], '');
});

// Cas 3 : guillemets internes doublés (échappement CSV)
test('guillemets internes doublés', () => {
  const csv = toCsv([{ question: 'Il a dit "oui"', answer: 'ok' }]);
  assert.ok(csv.includes('"Il a dit ""oui"""\t"ok"\t""'));
});

// Cas 4 : aucun retour à la ligne dans les champs ne casse la structure (les \n restent dans le champ cité)
test('retours à la ligne dans un champ restent dans le champ cité', () => {
  const csv = toCsv([{ question: 'ligne1\nligne2', answer: 'R' }]);
  const lines = csv.split('\r\n');
  assert.equal(lines.length, 3); // en-tête + 1 ligne logique + finale vide
  assert.ok(lines[1].includes('"ligne1\nligne2"'));
});

// Cas 5 : liste vide -> seulement l'en-tête
test('liste vide -> en-tête seul', () => {
  assert.equal(toCsv([]), 'Question\tRéponse\tSource\r\n');
});

console.log(passed + ' tests réussis');
