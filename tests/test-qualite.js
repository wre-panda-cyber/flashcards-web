/*
 * Tests de QUALITÉ des cartes de data/*.js (pas seulement la présence d'une source) :
 * - une question n'est pas une URL, ni un titre de page contenant « | » ;
 *   elle se termine par « ? » ou commence par un verbe d'instruction
 *   (Définir, Citer, Expliquer, Donner) ;
 * - la réponse fait entre 20 et 300 caractères et ne contient pas de bruit
 *   de navigation (« Menu », « Accéder au contenu », « Fermer ») ;
 * - une carte validée a un statut « valide » et une date de validation ;
 * - aucun jeu publié avec zéro carte valide.
 * Exécution : node tests/test-qualite.js (inclus dans run-all.js et la CI).
 */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

let passed = 0;
let failed = 0;
function test(name, fn) {
  try {
    fn();
    passed++;
    console.log('ok - ' + name);
  } catch (err) {
    failed++;
    console.error('ÉCHEC - ' + name + ' : ' + err.message);
    process.exitCode = 1;
  }
}

const VERBES = ['Définir', 'Citer', 'Expliquer', 'Donner'];
const BRUIT = ['Menu', 'Accéder au contenu', 'Fermer'];

function estQuestionValide(q) {
  const question = String(q || '').trim();
  if (/^https?:\/\//i.test(question)) return false;           // une URL n'est pas une question
  if (question.includes(' | ')) return false;                  // titre de page « Site | Page »
  if (question.endsWith('?')) return true;
  return VERBES.some((v) => question.startsWith(v));
}

function estReponseValide(a) {
  const reponse = String(a || '');
  if (reponse.length < 20 || reponse.length > 300) return false;
  return !BRUIT.some((b) => reponse.includes(b));
}

function chargerDecks() {
  const dir = path.join(__dirname, '..', 'data');
  const fichiers = fs.readdirSync(dir).filter((f) => f.endsWith('.js'));
  const decks = {};
  for (const f of fichiers) {
    const code = fs.readFileSync(path.join(dir, f), 'utf8');
    const sandbox = { window: {} };
    vm.runInNewContext(code, sandbox);
    Object.assign(decks, sandbox.window.FLASHCARDS_DECKS || {});
  }
  return decks;
}

const decks = chargerDecks();
const slugs = Object.keys(decks);

// Cas 1 : au moins un jeu par sujet attendu
test('les 6 sujets sont présents dans data/', () => {
  for (const s of ['nis2', 'iso27001', 'droit-francais', 'droit-international', 'geopolitique', 'guerre-economique']) {
    assert.ok(slugs.includes(s), 'sujet manquant : ' + s);
  }
});

// Cas 2 : aucune question n'est une URL ou un titre de page « X | Y »
test('aucune question n\'est une URL ni un titre de page', () => {
  for (const [slug, deck] of Object.entries(decks)) {
    for (const c of deck.cartes) {
      assert.ok(!/^https?:\/\//i.test(c.question.trim()), `${slug}: question = URL -> ${c.question}`);
      assert.ok(!c.question.includes(' | '), `${slug}: question = titre de page -> ${c.question}`);
    }
  }
});

// Cas 3 : chaque question se termine par « ? » ou commence par un verbe d'instruction
test('chaque question est une vraie question ou une consigne', () => {
  for (const [slug, deck] of Object.entries(decks)) {
    for (const c of deck.cartes) {
      assert.ok(estQuestionValide(c.question), `${slug}: question non conforme -> "${c.question}"`);
    }
  }
});

// Cas 4 : chaque réponse fait 20-300 caractères, sans bruit de navigation
test('chaque réponse fait 20-300 caractères sans bruit de navigation', () => {
  for (const [slug, deck] of Object.entries(decks)) {
    for (const c of deck.cartes) {
      assert.ok(estReponseValide(c.answer), `${slug}: réponse non conforme (${String(c.answer).length} car.) -> "${String(c.answer).slice(0, 60)}…"`);
    }
  }
});

// Cas 5 : chaque carte validée a statut « valide » et une date de validation
test('chaque carte a statut "valide" et date_validation', () => {
  for (const [slug, deck] of Object.entries(decks)) {
    for (const c of deck.cartes) {
      assert.equal(c.statut, 'valide', `${slug}: statut non valide`);
      assert.ok(c.date_validation && /^\d{4}-\d{2}-\d{2}$/.test(c.date_validation), `${slug}: date_validation manquante`);
      assert.ok('relecteur' in c, `${slug}: champ relecteur absent`);
    }
  }
});

// Cas 6 : aucun jeu publié avec zéro carte
test('aucun sujet n\'est vide', () => {
  for (const [slug, deck] of Object.entries(decks)) {
    assert.ok(deck.cartes.length > 0, `${slug}: jeu publié avec zéro carte`);
  }
});

console.log(passed + ' tests réussis' + (failed ? `, ${failed} ÉCHEC(S)` : ''));
