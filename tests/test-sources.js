/*
 * Tests de la règle « aucune carte sans source » :
 * - validateDeck signale les cartes sans URL de source
 * - tous les jeux data/<sujet>.js ont une source sur chaque carte
 * - le CSV exporte la colonne Source
 * Exécution : node tests/test-sources.js
 */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { validateDeck, addCardToDeck, toCsv } = require('../flashcards-core.js');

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

// Cas 1 : validateDeck laisse passer une carte sourcée
test('validateDeck accepte une carte avec source', () => {
  const invalides = validateDeck([{ question: 'Q', answer: 'R', source: { url: 'https://exemple.fr' } }]);
  assert.equal(invalides.length, 0);
});

// Cas 2 : validateDeck signale une carte sans source
test('validateDeck signale une carte sans source', () => {
  const invalides = validateDeck([
    { question: 'Q1', answer: 'R1', source: { url: 'https://exemple.fr' } },
    { question: 'Q2', answer: 'R2' },
    { question: 'Q3', answer: 'R3', source: {} }
  ]);
  assert.equal(invalides.length, 2);
});

// Cas 3 : chaque jeu data/<sujet>.js a une source sur chaque carte
test('tous les jeux data/*.js sont entièrement sourcés', () => {
  const dir = path.join(__dirname, '..', 'data');
  const fichiers = fs.readdirSync(dir).filter((f) => f.endsWith('.js'));
  assert.ok(fichiers.length >= 6, 'au moins 6 jeux attendus, trouvés : ' + fichiers.length);
  for (const f of fichiers) {
    const code = fs.readFileSync(path.join(dir, f), 'utf8');
    const sandbox = { window: {} };
    vm.runInNewContext(code, sandbox);
    const decks = sandbox.window.FLASHCARDS_DECKS || {};
    for (const [slug, deck] of Object.entries(decks)) {
      assert.ok(deck.cartes.length > 0, `${f}: le sujet ${slug} est vide`);
      const invalides = validateDeck(deck.cartes);
      assert.equal(invalides.length, 0, `${f} (${slug}): ${invalides.length} carte(s) sans source`);
    }
  }
});

// Cas 4 : le CSV comporte la colonne Source avec l'URL
test('toCsv exporte la colonne Source', () => {
  const csv = toCsv([{ question: 'Q', answer: 'R', source: { url: 'https://exemple.fr' } }]);
  assert.ok(csv.startsWith('Question\tRéponse\tSource\r\n'));
  assert.ok(csv.includes('"Q"\t"R"\t"https://exemple.fr"'));
});

// Cas 5 : carte sans source -> colonne Source vide
test('toCsv : source absente -> champ Source vide', () => {
  const csv = toCsv([{ question: 'Q', answer: 'R' }]);
  assert.ok(csv.includes('"Q"\t"R"\t""'));
});

// Cas 6 : le validateur refuse d'ajouter une carte sans source à un jeu
test('addCardToDeck refuse une carte sans source', () => {
  const deck = [];
  const res = addCardToDeck(deck, { question: 'Q', answer: 'R' });
  assert.equal(res.ok, false);
  assert.equal(deck.length, 0);
});

// Cas 7 : le validateur accepte une carte avec source
test('addCardToDeck accepte une carte avec source', () => {
  const deck = [];
  const res = addCardToDeck(deck, { question: 'Q', answer: 'R', source: { url: 'https://exemple.fr' } });
  assert.equal(res.ok, true);
  assert.equal(deck.length, 1);
});

console.log(passed + ' tests réussis');
