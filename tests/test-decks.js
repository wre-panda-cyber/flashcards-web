/*
 * Tests des jeux de cartes data/*.js :
 * - chaque fichier charge sans erreur ;
 * - chaque carte a une source (URL) ;
 * - chaque sujet a au moins une carte ;
 * - aucune question n'est une URL ou un titre de page ;
 * - aucune réponse ne contient de bruit de navigation.
 * Exécution : node tests/test-decks.js (inclus dans run-all.js et la CI).
 */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('ok - ' + name); }
  catch (err) { console.error('ÉCHEC - ' + name + ' : ' + err.message); process.exitCode = 1; }
}

const dir = path.join(__dirname, '..', 'data');
const fichiers = fs.readdirSync(dir).filter((f) => f.endsWith('.js'));
const decks = {};
for (const f of fichiers) {
  const sandbox = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(dir, f), 'utf8'), sandbox);
  Object.assign(decks, sandbox.window.FLASHCARDS_DECKS || {});
}
const slugs = Object.keys(decks);

test('les 8 sujets sont présents et chaque data/*.js charge', () => {
  for (const s of ['nis2', 'iso27001', 'droit-francais', 'droit-international', 'geopolitique', 'guerre-economique', 'europe', 'usa']) {
    assert.ok(slugs.includes(s), 'sujet manquant : ' + s);
  }
});

test('chaque sujet a au moins une carte', () => {
  for (const [slug, deck] of Object.entries(decks)) {
    assert.ok(deck.cartes.length >= 1, slug + ' est vide');
  }
});

test('chaque carte a une source avec URL', () => {
  for (const [slug, deck] of Object.entries(decks)) {
    for (const c of deck.cartes) {
      assert.ok(c.source && /^https?:\/\//.test(c.source.url || ''), `${slug}: carte sans source URL`);
    }
  }
});

test('aucune question n\'est une URL ou un titre de page', () => {
  for (const [slug, deck] of Object.entries(decks)) {
    for (const c of deck.cartes) {
      const q = String(c.question || '').trim();
      assert.ok(!/^https?:\/\//i.test(q), `${slug}: question = URL`);
      assert.ok(!q.includes(' | '), `${slug}: question = titre de page`);
    }
  }
});

test('aucune réponse ne contient de bruit de navigation', () => {
  for (const [slug, deck] of Object.entries(decks)) {
    for (const c of deck.cartes) {
      const a = String(c.answer || '');
      for (const bruit of ['Menu', 'Accéder au contenu', 'Fermer', 'Accepter les cookies']) {
        assert.ok(!a.includes(bruit), `${slug}: réponse contient « ${bruit} »`);
      }
      assert.ok(a.length >= 20 && a.length <= 300, `${slug}: réponse de ${a.length} car.`);
    }
  }
});

console.log(passed + ' tests réussis');
