/*
 * Tests du parseur — exécutables avec : node tests/test-parser.js
 * Aucun paquet externe requis (module assert de Node).
 */
'use strict';
const assert = require('node:assert/strict');
const { parseText } = require('../flashcards-core.js');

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

// Cas 1 : format « Terme : définition »
test('parse « Terme : définition »', () => {
  const { cards, unrecognized } = parseText('Capitale de la France : Paris\nOSS : Open Source Software');
  assert.equal(cards.length, 2);
  assert.deepEqual(cards[0], { question: 'Capitale de la France', answer: 'Paris' });
  assert.deepEqual(cards[1], { question: 'OSS', answer: 'Open Source Software' });
  assert.equal(unrecognized.length, 0);
});

// Cas 2 : format « Q: … / R: … »
test('parse « Q: » suivi de « R: »', () => {
  const { cards } = parseText('Q: Quel est le port par défaut de SSH ?\nR: 22');
  assert.equal(cards.length, 1);
  assert.deepEqual(cards[0], { question: 'Quel est le port par défaut de SSH ?', answer: '22' });
});

// Cas 3 : titre Markdown suivi de texte
test('parse titre Markdown + paragraphe', () => {
  const { cards } = parseText('# RGPD\nRèglement européen sur la protection des données, entré en vigueur en 2018.');
  assert.equal(cards.length, 1);
  assert.deepEqual(cards[0], { question: 'RGPD', answer: 'Règlement européen sur la protection des données, entré en vigueur en 2018.' });
});

// Cas 4 : lignes non reconnues conservées, pas perdues
test('lignes non reconnues listées à part', () => {
  const { cards, unrecognized } = parseText('Socket : interface de communication\nceci n est pas une carte\nQ: sans réponse suivante');
  assert.equal(cards.length, 1);
  assert.ok(unrecognized.includes('ceci n est pas une carte'));
  assert.ok(unrecognized.some((l) => l.includes('sans réponse suivante')));
});

// Cas 5 : texte vide
test('texte vide -> aucune carte', () => {
  const { cards, unrecognized } = parseText('   \n  ');
  assert.equal(cards.length, 0);
  assert.equal(unrecognized.length, 0);
});

// Cas 6 : « R: » orphelin signalé comme non reconnu
test('« R: » sans « Q: » précédent est non reconnu', () => {
  const { cards, unrecognized } = parseText('R: 42');
  assert.equal(cards.length, 0);
  assert.equal(unrecognized.length, 1);
});

// Cas 7 : plusieurs titres Markdown avec blocs séparés par une ligne vide
test('plusieurs titres Markdown séparés', () => {
  const { cards } = parseText('## NIS2\nDirective sécurité des réseaux.\n\n## ISO 27001\nNorme de sécurité de l information.');
  assert.equal(cards.length, 2);
  assert.equal(cards[0].question, 'NIS2');
  assert.equal(cards[1].question, 'ISO 27001');
});

console.log(passed + ' tests réussis');
