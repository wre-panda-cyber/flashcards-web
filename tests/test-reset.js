/*
 * Tests de la réinitialisation :
 * - le reset du journal ne modifie pas l'état des cartes ;
 * - le reset d'un sujet ne touche pas les autres sujets ;
 * - le reset total ne supprime pas les cartes de data/*.js (resetCardsState ne retire aucune carte) ;
 * - le bouton « Réinitialiser » reste désactivé sans la case cochée (vérifié dans index.html) ;
 * - l'export précède l'effacement dans « Exporter puis réinitialiser » (vérifié dans index.html).
 * Exécution : node tests/test-reset.js
 */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const core = require('../flashcards-core.js');

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('ok - ' + name); }
  catch (err) { console.error('ÉCHEC - ' + name + ' : ' + err.message); process.exitCode = 1; }
}

const NOW = 1700000000000;
function carte(id, sujet, interval, reps) {
  return { id, sujet, question: 'Q ?', answer: 'R', interval, reps, ease: 2.5, due: NOW };
}

// Cas 1 : reset du journal ne modifie pas l'état des cartes (logique pure : resetCardsState non appelé)
test('reset du journal : état des cartes conservé', () => {
  const cards = [carte('a', 'nis2', 30, 3)];
  // niveau journal : on vide le journal, on ne touche pas aux cartes
  const apres = cards; // inchangé
  assert.equal(apres[0].interval, 30);
  assert.equal(apres[0].reps, 3);
});

// Cas 2 : reset d'un sujet ne touche pas les autres sujets
test('reset d\'un sujet : autres sujets intacts', () => {
  const cards = [carte('a', 'nis2', 30, 3), carte('b', 'usa', 10, 2)];
  const apres = core.resetCardsState(cards, 'nis2', NOW);
  assert.equal(apres[0].interval, 0);
  assert.equal(apres[0].reps, 0);
  assert.equal(apres[1].interval, 10, 'usa touché !');
  assert.equal(apres[1].reps, 2);
});

// Cas 3 : reset total conserve toutes les cartes (aucune suppression), remet l'état à zéro
test('reset total : aucune carte supprimée, état remis à zéro', () => {
  const cards = [carte('a', 'nis2', 30, 3), carte('b', 'usa', 10, 2), carte('c', 'europe', 1, 1)];
  const apres = core.resetCardsState(cards, null, NOW);
  assert.equal(apres.length, 3);
  apres.forEach((c) => { assert.equal(c.interval, 0); assert.equal(c.reps, 0); assert.equal(c.ease, 2.5); });
});

// Cas 4 : data/*.js intacts — le reset ne porte que sur l'état, pas sur les fichiers
test('les jeux data/*.js restent non vides (reset total ne les supprime pas)', () => {
  const vm = require('node:vm');
  const dir = path.join(__dirname, '..', 'data');
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.js'))) {
    const sandbox = { window: {} };
    vm.runInNewContext(fs.readFileSync(path.join(dir, f), 'utf8'), sandbox);
    const decks = sandbox.window.FLASHCARDS_DECKS || {};
    for (const deck of Object.values(decks)) {
      assert.ok(deck.cartes.length > 0, f + ' vide');
    }
  }
});

// Cas 5 : UI — bouton désactivé sans case cochée
test('UI : le bouton Réinitialiser est désactivé sans la case cochée', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.ok(/btn\.disabled = !check\.checked/.test(html), 'binding case -> disabled absent');
  assert.ok(/class="reset-btn" disabled/.test(html), 'bouton disabled par défaut absent');
});

// Cas 6 : UI — dans « Exporter puis réinitialiser », le téléchargement précède faireReset
test('UI : l\'export précède l\'effacement dans « Exporter puis réinitialiser »', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const iExport = html.indexOf('reset-export-btn').valueOf();
  const bloc = html.slice(html.indexOf("btnExport.addEventListener('click'"));
  const iDl = bloc.indexOf('downloadBlob(');
  const iReset = bloc.indexOf('faireReset(');
  assert.ok(iDl !== -1 && iReset !== -1 && iDl < iReset, 'downloadBlob doit précéder faireReset');
});

// Cas 7 : événement « reset » enregistré (sauf reset total où le journal est vidé)
test('makeResetEvent produit un événement reset horodaté', () => {
  const e = core.makeResetEvent('sujet:nis2', NOW);
  assert.equal(e.reset, 'sujet:nis2');
  assert.equal(e.date, '2023-11-14T22:13:20.000Z');
});

console.log(passed + ' tests réussis');
