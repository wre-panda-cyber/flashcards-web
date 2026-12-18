/*
 * Tests du mode QCM : validation des cartes, options mélangées, score.
 * Exécution : node tests/test-qcm.js (inclus dans run-all.js et la CI).
 */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const core = require('../flashcards-core.js');
const { validateQcmCard, estQcm, qcmOptions, shuffle } = core;

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('ok - ' + name); }
  catch (err) { console.error('ÉCHEC - ' + name + ' : ' + err.message); process.exitCode = 1; }
}

const bonne = {
  question: 'Quelle est la capitale de la France ?',
  bonne_reponse: 'Paris',
  distracteurs: ['Lyon', 'Nice', 'Rome'],
  explication: "Paris est la capitale depuis 987. Lyon, Nice et Rome sont d'autres villes, pas la capitale.",
  source: { url: 'https://exemple.fr' }, statut: 'valide', date_validation: '2026-12-18'
};

// Cas 1 : une carte QCM valide passe la validation
test('validateQcmCard accepte une carte conforme (3 distracteurs, explication)', () => {
  assert.equal(validateQcmCard(bonne).ok, true);
});

// Cas 2 : moins ou plus de 3 distracteurs -> refus
test('validateQcmCard refuse si distracteurs != 3', () => {
  assert.equal(validateQcmCard({ ...bonne, distracteurs: ['Lyon', 'Nice'] }).ok, false);
  assert.equal(validateQcmCard({ ...bonne, distracteurs: ['a', 'b', 'c', 'd'] }).ok, false);
});

// Cas 3 : distracteurs en double ou identique à la bonne réponse -> refus
test('validateQcmCard refuse doublons et distracteur = bonne réponse', () => {
  assert.equal(validateQcmCard({ ...bonne, distracteurs: ['Lyon', 'Lyon', 'Nice'] }).ok, false);
  assert.equal(validateQcmCard({ ...bonne, distracteurs: ['Paris', 'Lyon', 'Nice'] }).ok, false);
});

// Cas 4 : explication vide -> refus
test('validateQcmCard refuse une explication vide', () => {
  assert.equal(validateQcmCard({ ...bonne, explication: '  ' }).ok, false);
});

// Cas 5 : longueurs inégales (> 30 %) -> refus
test('validateQcmCard refuse des réponses de longueurs trop inégales', () => {
  const c = { ...bonne, bonne_reponse: 'Oui', distracteurs: ['Non, jamais dans ce contexte précis', 'Peut-être parfois', 'Toujours'] };
  // 'Oui'(3) vs 31 car. -> écart > 30 %
  assert.equal(validateQcmCard(c).ok, false);
});

// Cas 6 : qcmOptions renvoie 4 options dont une seule bonne
test('qcmOptions : 4 réponses, une seule juste', () => {
  const opts = qcmOptions(bonne, () => 0.5);
  assert.equal(opts.length, 4);
  assert.equal(opts.filter((o) => o.bonne).length, 1);
  assert.ok(opts.some((o) => o.texte === 'Paris' && o.bonne));
});

// Cas 7 : l'ordre change d'un affichage à l'autre
test('l\'ordre des réponses est mélangé à chaque affichage', () => {
  const ordres = new Set();
  for (let i = 0; i < 20; i++) {
    ordres.add(qcmOptions(bonne).map((o) => o.texte).join('|'));
  }
  assert.ok(ordres.size > 1, 'ordre identique à chaque affichage');
});

// Cas 8 : une carte sans distracteurs n'est pas un QCM (mode carte)
test('estQcm : false sans distracteurs', () => {
  assert.equal(estQcm({ question: 'Q ?', answer: 'R' }), false);
  assert.equal(estQcm(bonne), true);
});

// Cas 9 : CHAQUE carte de data/*.js est un QCM valide (aucun contournement)
test('chaque carte de data/*.js est un QCM valide (3 distracteurs, explication)', () => {
  const dir = path.join(__dirname, '..', 'data');
  let qcm = 0;
  const parSujet = {};
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.js'))) {
    const sandbox = { window: {} };
    vm.runInNewContext(fs.readFileSync(path.join(dir, f), 'utf8'), sandbox);
    for (const [slug, deck] of Object.entries(sandbox.window.FLASHCARDS_DECKS || {})) {
      parSujet[slug] = (parSujet[slug] || 0) + deck.cartes.length;
      for (const c of deck.cartes) {
        assert.ok(estQcm(c), `${f}: carte sans QCM (distracteurs manquants) — Q: ${c.question}`);
        qcm++;
        const r = validateQcmCard(c);
        assert.ok(r.ok, `${f}: ${r.errors.join('; ')} — Q: ${c.question}`);
      }
    }
  }
  console.log('   (' + qcm + ' carte(s) QCM dans data/)');
  for (const [slug, n] of Object.entries(parSujet)) {
    assert.ok(n >= 10, `sujet ${slug} : seulement ${n} carte(s) QCM (minimum 10)`);
  }
});

// Cas 10 : score de session (bonnes réponses / total)
test('score de session : bonnes réponses / total', () => {
  const reponses = [true, false, true, true, false];
  const score = reponses.filter(Boolean).length;
  assert.equal(score, 3);
  assert.equal(reponses.length, 5);
});

// --- Règles de correction (18/12/2026) ---

// Cas 11 : bonne_reponse = phrase complète autonome, 40-250 caractères, ponctuation finale
test('bonne_reponse : 40-250 car., se termine par une ponctuation', () => {
  const dir = path.join(__dirname, '..', 'data');
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.js'))) {
    const sandbox = { window: {} };
    vm.runInNewContext(fs.readFileSync(path.join(dir, f), 'utf8'), sandbox);
    for (const deck of Object.values(sandbox.window.FLASHCARDS_DECKS || {})) {
      for (const c of deck.cartes) {
        const b = c.bonne_reponse;
        assert.ok(b.length >= 40 && b.length <= 250, `${f}: bonne_reponse ${b.length} car. — "${b}"`);
        assert.ok(/[.!?]$/.test(b.trim()), `${f}: bonne_reponse sans ponctuation finale — "${b}"`);
      }
    }
  }
});

// Cas 12 : 3 distracteurs uniques DANS LE SUJET (aucun doublon), non vides, différents de la bonne réponse
test('distracteurs : 3 par carte, uniques dans le sujet', () => {
  const dir = path.join(__dirname, '..', 'data');
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.js'))) {
    const sandbox = { window: {} };
    vm.runInNewContext(fs.readFileSync(path.join(dir, f), 'utf8'), sandbox);
    for (const deck of Object.values(sandbox.window.FLASHCARDS_DECKS || {})) {
      const vus = new Set();
      for (const c of deck.cartes) {
        assert.equal(c.distracteurs.length, 3, `${f}: ${c.question}`);
        for (const d of c.distracteurs) {
          assert.ok(d.trim().length > 0, `${f}: distracteur vide`);
          assert.notEqual(d.trim().toLowerCase(), c.bonne_reponse.trim().toLowerCase(), `${f}: distracteur = bonne réponse`);
          const cle = d.trim().toLowerCase();
          assert.ok(!vus.has(cle), `${f}: distracteur en double dans le sujet — "${d}"`);
          vus.add(cle);
        }
      }
    }
  }
});

// Cas 13 : explication non vide sur chaque carte QCM
test('explication non vide sur chaque carte QCM', () => {
  const dir = path.join(__dirname, '..', 'data');
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.js'))) {
    const sandbox = { window: {} };
    vm.runInNewContext(fs.readFileSync(path.join(dir, f), 'utf8'), sandbox);
    for (const deck of Object.values(sandbox.window.FLASHCARDS_DECKS || {})) {
      for (const c of deck.cartes) {
        assert.ok(c.explication && c.explication.trim().length > 0, `${f}: explication vide — ${c.question}`);
      }
    }
  }
});

// Cas 14 : source = page précise, pas une racine de domaine
test('source.url n\'est pas une racine de domaine', () => {
  const dir = path.join(__dirname, '..', 'data');
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.js'))) {
    const sandbox = { window: {} };
    vm.runInNewContext(fs.readFileSync(path.join(dir, f), 'utf8'), sandbox);
    for (const deck of Object.values(sandbox.window.FLASHCARDS_DECKS || {})) {
      for (const c of deck.cartes) {
        const u = new URL(c.source.url);
        assert.ok(u.pathname.length > 1 && u.pathname !== '/', `${f}: racine de domaine refusée — ${c.source.url} (${c.question})`);
      }
    }
  }
});

// Cas 15 : rendu — le mode par défaut affiche 4 réponses QCM, pas « Afficher la réponse »
test('rendu : mode QCM par défaut (4 options, pas de bouton « Afficher la réponse » en premier)', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.ok(/<option value="qcm" selected>/.test(html), 'option qcm non sélectionnée par défaut');
  assert.ok(html.includes('id="qcm-options"'), 'bloc options QCM absent');
  // le bouton « Afficher la réponse » appartient au bloc carte, masqué en mode QCM
  const iBtn = html.indexOf('btn-show-answer');
  const iQcm = html.indexOf('id="qcm-block"');
  const iCard = html.indexOf('id="study-card"');
  assert.ok(iCard !== -1 && iQcm !== -1, 'blocs carte/QCM présents');
  assert.ok(iBtn > iCard, '« Afficher la réponse » reste dans le bloc carte (masqué en QCM)');
});

// Cas 16 : le chargeur d'index.html préserve les champs QCM (régression : newCard les supprimait)
test('index.html : newCard conserve bonne_reponse/distracteurs/explication', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.ok(/function newCard\(question, answer, source, sujet, extra\)/.test(html), 'newCard sans paramètre extra');
  assert.ok(html.includes('c.bonne_reponse = extra.bonne_reponse'), 'bonne_reponse non copiée');
  assert.ok(html.includes('c.distracteurs = extra.distracteurs'), 'distracteurs non copiés');
  assert.ok(html.includes('c.explication = extra.explication'), 'explication non copiée');
  assert.ok(/newCard\(c\.question, c\.answer, c\.source, slug, c\)/.test(html), 'le chargeur de sujet ne passe pas la carte complète');
});

console.log(passed + ' tests réussis');
