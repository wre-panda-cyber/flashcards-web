/*
 * Test de tools/suivi_obsidian.py : le script produit une note valide
 * à partir du CSV fictif de tests/fixtures/ (données inventées).
 * Exécution : node tests/test-suivi.js
 */
'use strict';
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('ok - ' + name); }
  catch (err) { console.error('ÉCHEC - ' + name + ' : ' + err.message); process.exitCode = 1; }
}

const racine = path.join(__dirname, '..');
const csvFictif = path.join(racine, 'tests', 'fixtures', 'journal_fictif.csv');
const script = path.join(racine, 'tools', 'suivi_obsidian.py');

// Cas 1 : le script produit une note nommée aaaammjj-suivi-revision-<slug>.md
test('suivi_obsidian.py produit une note nommée correctement', () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'suivi-'));
  execFileSync('python3', [script, csvFictif, out, '--sujet', 'nis2'], { encoding: 'utf8' });
  const fichiers = fs.readdirSync(out);
  assert.equal(fichiers.length, 1);
  assert.ok(/^\d{8}-suivi-revision-nis2\.md$/.test(fichiers[0]), 'nom : ' + fichiers[0]);
});

// Cas 2 : le frontmatter YAML est valide (champs requis, description entre guillemets)
test('frontmatter YAML valide (type, description, domaine, sujet, tags, date, etat)', () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'suivi-'));
  execFileSync('python3', [script, csvFictif, out], { encoding: 'utf8' });
  const note = fs.readFileSync(path.join(out, fs.readdirSync(out)[0]), 'utf8');
  const m = note.match(/^---\n([\s\S]*?)\n---\n/);
  assert.ok(m, 'frontmatter --- introuvable');
  const fm = m[1];
  for (const cle of ['type:', 'description:', 'domaine:', 'sujet:', 'tags:', 'date:', 'etat:']) {
    assert.ok(fm.includes(cle), 'clé manquante : ' + cle);
  }
  assert.ok(/description: "[^"]+"/.test(fm), 'description entre guillemets requise');
  // mini-parseur YAML : chaque ligne est « cle: valeur »
  for (const ligne of fm.split('\n')) {
    assert.ok(/^[a-z_]+: /.test(ligne), 'ligne YAML invalide : ' + ligne);
  }
  assert.ok(note.includes('## Tableau par sujet'));
  assert.ok(note.includes('nis2'));
  assert.ok(note.includes('## Courbe hebdomadaire'));
});

console.log(passed + ' tests réussis');
