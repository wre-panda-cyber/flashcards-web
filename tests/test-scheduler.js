/*
 * Tests unitaires de la planification espacée (SM-2 simplifié).
 * Exécution : node tests/test-scheduler.js
 */
'use strict';
const assert = require('node:assert/strict');
const { schedule, dueDate } = require('../flashcards-core.js');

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

const initial = { ease: 2.5, interval: 0, reps: 0 };

// Cas 1 : « Bien » (3) sur une carte neuve -> 1 jour
test('Bien sur carte neuve -> intervalle 1 jour', () => {
  const s = schedule(initial, 3);
  assert.equal(s.interval, 1);
  assert.equal(s.reps, 1);
});

// Cas 2 : deuxième « Bien » -> 6 jours
test('deuxième Bien consécutif -> intervalle 6 jours', () => {
  const s = schedule(schedule(initial, 3), 3);
  assert.equal(s.interval, 6);
  assert.equal(s.reps, 2);
});

// Cas 3 : troisième « Bien » -> intervalle * ease arrondi (6 * 2.6 = 16)
test('troisième Bien -> intervalle 6 * ease arrondi', () => {
  const s1 = schedule(initial, 3);
  const s2 = schedule(s1, 3);
  const s3 = schedule(s2, 3);
  assert.equal(s3.interval, Math.round(6 * s2.ease));
  assert.ok(s3.interval > 6);
});

// Cas 4 : « À revoir » (0) remet reps à 0 et intervalle à 1 jour
test('À revoir -> reps 0, intervalle 1 jour', () => {
  const s = schedule(schedule(schedule(initial, 3), 3), 0);
  assert.equal(s.reps, 0);
  assert.equal(s.interval, 1);
});

// Cas 5 : « Difficile » (1) aussi remet à 1 jour
test('Difficile -> intervalle 1 jour', () => {
  const s = schedule(schedule(initial, 3), 1);
  assert.equal(s.interval, 1);
  assert.equal(s.reps, 0);
});

// Cas 6 : « Facile » (5) augmente ease plus que « Bien », ease jamais < 1.3
test('Facile augmente ease ; plancher 1.3', () => {
  let s = initial;
  for (let i = 0; i < 10; i++) s = schedule(s, 0);
  assert.equal(s.ease, 1.3);
  const easy = schedule(initial, 5);
  const good = schedule(initial, 3);
  assert.ok(easy.ease > good.ease);
});

// Cas 7 : les intervalles changent selon le bouton choisi
test('les 4 boutons produisent des trajectoires différentes', () => {
  const seq = [3, 3, 3, 3];
  let s = initial;
  for (const g of seq) s = schedule(s, g);
  const againEnd = schedule(schedule(schedule(initial, 3), 0), 3);
  assert.notEqual(againEnd.interval, schedule(schedule(schedule(initial, 3), 3), 3).interval);
});

// Cas 8 : dueDate ajoute interval jours à la date courante
test('dueDate = now + interval jours', () => {
  const now = 1700000000000;
  const s = { ease: 2.5, interval: 6, reps: 2 };
  assert.equal(dueDate(s, now), now + 6 * 24 * 3600 * 1000);
});

console.log(passed + ' tests réussis');
