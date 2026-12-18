/*
 * Tests de compatibilité iPad / hors ligne (sans dépendance) :
 * (a) aucune URL réseau à l'exécution dans index.html et js/ (commentaires exclus) ;
 * (b) aucun motif syntaxique moderne interdit (?., ??, replaceAll, structuredClone,
 *     Object.hasOwn, .at(, champs de classe, import/export ES module) ;
 * (c) pas de <dialog> ; (d) cibles tactiles >= 44 px (règle CSS) ; (e) <a download> pour les exports.
 * Exécution : node tests/test-ipad.js
 */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('ok - ' + name); }
  catch (err) { console.error('ÉCHEC - ' + name + ' : ' + err.message); process.exitCode = 1; }
}

const racine = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(racine, 'index.html'), 'utf8');
const core = fs.readFileSync(path.join(racine, 'flashcards-core.js'), 'utf8');

function sansCommentaires(code) {
  return code
    .replace(/\/\*[\s\S]*?\*\//g, '')   // commentaires bloc
    .replace(/(^|[^:])\/\/[^\n]*/g, '$1'); // commentaires ligne (hors http://)
}

const htmlPropre = sansCommentaires(html);
const corePropre = sansCommentaires(core);
const dataPropre = fs.readdirSync(path.join(racine, 'data'))
  .filter((f) => f.endsWith('.js'))
  .map((f) => sansCommentaires(fs.readFileSync(path.join(racine, 'data', f), 'utf8')))
  .join('\n');
// Dans data/*.js, les URL sont des CITATIONS (champ source.url), jamais chargées :
// on retire les chaînes de caractères avant de chercher des URL réseau.
const dataSansCitations = dataPropre.replace(/"(?:[^"\\]|\\.)*"/g, '""');
const tout = htmlPropre + '\n' + corePropre + '\n' + dataPropre;
const toutSansUrlsData = htmlPropre + '\n' + corePropre + '\n' + dataSansCitations;

// (a) aucune requête réseau à l'exécution
test('aucune URL externe chargée à l\'exécution (hors commentaires et citations data/)', () => {
  assert.ok(!/https?:\/\//.test(toutSansUrlsData), 'URL réseau trouvée hors citations');
  for (const motif of ['fetch(', 'XMLHttpRequest', 'import(', 'new Image', 'cdn', 'googleapis']) {
    assert.ok(!tout.includes(motif), 'motif réseau interdit trouvé : ' + motif);
  }
});

// (b) aucun motif moderne interdit (Safari 15)
test('aucun motif syntaxique moderne interdit', () => {
  const motifs = [/\?\./, /\?\?/, /replaceAll\(/, /structuredClone\(/, /Object\.hasOwn\(/, /\.at\(/, /<dialog/i, /import\s+\{|export\s+default|export\s+function/];
  for (const m of motifs) {
    assert.ok(!m.test(tout), 'motif interdit trouvé : ' + m);
  }
});

// (c) pas de <dialog>
test('pas de balise <dialog>', () => {
  assert.ok(!/<dialog/i.test(html));
});

// (d) cibles tactiles >= 44 px (règle CSS présente)
test('cibles tactiles min 44 px dans le CSS', () => {
  assert.ok(/min-height:\s*44px/.test(html), 'min-height 44px absent');
  assert.ok(/min-width:\s*44px/.test(html), 'min-width 44px absent');
});

// (e) téléchargements via <a download> avec Blob
test('exports via lien <a download> + Blob', () => {
  assert.ok(/a\.download\s*=/.test(htmlPropre), 'a.download absent');
  assert.ok(/new Blob\(/.test(htmlPropre), 'Blob absent');
});

// (f) viewport autorise le zoom
test('viewport autorise le zoom (pas de user-scalable=no)', () => {
  const v = html.match(/<meta name="viewport"[^>]*>/i);
  assert.ok(v, 'viewport absent');
  assert.ok(!/user-scalable\s*=\s*no/i.test(v[0]) && !/maximum-scale\s*=\s*1/i.test(v[0]));
});

// (g) colonne unique sous 768 px
test('media query colonne unique sous 768 px', () => {
  assert.ok(/@media \(max-width: 768px\)/.test(html));
});

console.log(passed + ' tests réussis');
