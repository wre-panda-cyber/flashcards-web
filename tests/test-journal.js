/*
 * Tests du journal de révision : ajout d'événements, persistance (via stockage simulé),
 * append-only, limite, journal vide sans erreur.
 * Exécution : node tests/test-journal.js
 */
'use strict';
const assert = require('node:assert/strict');
const core = require('../flashcards-core.js');
const { makeEvent, appendEvent, loadJournal, saveJournal, JOURNAL_KEY, JOURNAL_LIMIT } = core;

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('ok - ' + name); }
  catch (err) { console.error('ÉCHEC - ' + name + ' : ' + err.message); process.exitCode = 1; }
}

// Stockage simulé (même interface que localStorage)
function fakeStorage() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k)
  };
}

// Cas 1 : un événement porte tous les champs requis
test('makeEvent produit date ISO, sujet, carte, note, intervalles, durée', () => {
  const e = makeEvent('nis2', 'c1', 3, 1, 6, 12.4, 1700000000000);
  assert.equal(e.date, '2023-11-14T22:13:20.000Z');
  assert.equal(e.sujet, 'nis2');
  assert.equal(e.carte, 'c1');
  assert.equal(e.note, 3);
  assert.equal(e.intervalle_avant, 1);
  assert.equal(e.intervalle_apres, 6);
  assert.equal(e.duree_secondes, 12);
});

// Cas 2 : ajouter 3 événements puis « recharger » (nouveau load) -> toujours là
test('3 événements persistent après rechargement simulé', () => {
  const s = fakeStorage();
  let j = loadJournal(s);
  for (let i = 0; i < 3; i++) {
    const r = appendEvent(j, makeEvent('nis2', 'c' + i, 3, 0, 1, 5, 1700000000000 + i * 60000));
    assert.equal(r.full, false);
    j = r.journal;
    saveJournal(s, j);
  }
  const relu = loadJournal(fakeStorageFrom(s));
  assert.equal(relu.length, 3);
  assert.equal(relu[2].carte, 'c2');
});
function fakeStorageFrom(src) { // simule un rechargement de page : nouvelle instance, mêmes données
  const m = new Map();
  return {
    getItem: (k) => src.getItem(k),
    setItem: (k, v) => m.set(k, v),
    removeItem: (k) => m.delete(k)
  };
}

// Cas 3 : append-only — les événements passés ne sont pas modifiés
test('appendEvent ne réécrit pas les événements passés', () => {
  let j = [];
  j = appendEvent(j, makeEvent('nis2', 'c1', 0, 6, 1, 3, 1700000000000)).journal;
  const avant = JSON.stringify(j[0]);
  j = appendEvent(j, makeEvent('nis2', 'c2', 5, 1, 6, 9, 1700000100000)).journal;
  assert.equal(JSON.stringify(j[0]), avant);
  assert.equal(j.length, 2);
});

// Cas 4 : limite atteinte -> full=true, aucun événement supprimé
test('limite de 5000 : full=true, rien n\'est supprimé', () => {
  let j = [];
  for (let i = 0; i < JOURNAL_LIMIT; i++) j = appendEvent(j, makeEvent('s', 'c', 3, 0, 1, 1, 1700000000000)).journal;
  const r = appendEvent(j, makeEvent('s', 'cx', 3, 0, 1, 1, 1700000000001));
  assert.equal(r.full, true);
  assert.equal(r.journal.length, JOURNAL_LIMIT);
});

// Cas 5 : journal vide -> aucune erreur
test('journal vide sans erreur', () => {
  const s = fakeStorage();
  const j = loadJournal(s);
  assert.deepEqual(j, []);
  const r = appendEvent(j, makeEvent('nis2', 'c1', 1, 1, 1, 4, Date.now()));
  assert.equal(r.journal.length, 1);
});

// Cas 6 : la clé de stockage est distincte de celle des cartes
test('clé journal distincte de la clé cartes', () => {
  assert.equal(JOURNAL_KEY, 'flashcards_journal_v1');
  assert.notEqual(JOURNAL_KEY, 'flashcards-web.cards.v1');
});

console.log(passed + ' tests réussis');
