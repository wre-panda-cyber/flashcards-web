/*
 * flashcards-core.js — logique pure (parseur + planification) sans dépendance.
 * Utilisable dans le navigateur (window.FlashcardsCore) et dans Node (module.exports).
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.FlashcardsCore = api;
})(typeof self !== 'undefined' ? self : globalThis, function () {
  'use strict';

  /**
   * Transforme un texte collé en cartes question/réponse.
   *
   * Formats reconnus (une carte par ligne reconnue) :
   *  1. « Terme : définition »        (séparateur « : » obligatoire)
   *  2. « Q: question » suivi de « R: réponse » sur la ligne suivante
   *  3. Titre Markdown (« # Titre » ou « ## Titre ») suivi d'un bloc de texte :
   *     la question est le titre, la réponse est le texte qui suit.
   *
   * @param {string} text
   * @returns {{cards: Array<{question: string, answer: string}>, unrecognized: string[]}}
   */
  function parseText(text) {
    const cards = [];
    const unrecognized = [];
    if (typeof text !== 'string' || text.trim() === '') {
      return { cards, unrecognized };
    }

    const lines = text.split(/\r?\n/);
    let pendingQ = null;      // question « Q: » en attente de sa « R: »
    let pendingTitle = null;  // titre Markdown en attente de son texte

    const flushTitle = function () {
      if (pendingTitle !== null) {
        if (pendingTitle.parts.length > 0) {
          cards.push({ question: pendingTitle.title, answer: pendingTitle.parts.join(' ') });
        } else {
          // Titre sans texte : la ligne du titre elle-même n'est pas perdue.
          unrecognized.push(pendingTitle.raw);
        }
        pendingTitle = null;
      }
    };

    for (const raw of lines) {
      const line = raw.trim();
      if (line === '') {
        flushTitle();
        continue;
      }

      const qMatch = line.match(/^Q\s*:\s*(.+)$/i);
      const rMatch = line.match(/^R\s*:\s*(.+)$/i);
      const titleMatch = line.match(/^(#{1,6})\s+(.+)$/);
      const defMatch = line.match(/^([^:]{1,200}?)\s*:\s*(.+)$/);

      if (qMatch) {
        flushTitle();
        if (pendingQ !== null) unrecognized.push(pendingQ);
        pendingQ = qMatch[1].trim();
        continue;
      }
      if (rMatch) {
        flushTitle();
        if (pendingQ !== null) {
          cards.push({ question: pendingQ, answer: rMatch[1].trim() });
          pendingQ = null;
        } else {
          unrecognized.push(raw.trim());
        }
        continue;
      }
      if (titleMatch) {
        flushTitle();
        if (pendingQ !== null) { unrecognized.push(pendingQ); pendingQ = null; }
        pendingTitle = { title: titleMatch[2].trim(), raw: raw.trim(), parts: [] };
        continue;
      }

      if (pendingTitle !== null) {
        pendingTitle.parts.push(line);
        continue;
      }
      if (pendingQ !== null) {
        // Ligne libre juste après un « Q: » : on la joint à la question.
        pendingQ += ' ' + line;
        continue;
      }
      if (defMatch) {
        cards.push({ question: defMatch[1].trim(), answer: defMatch[2].trim() });
        continue;
      }
      unrecognized.push(raw.trim());
    }

    if (pendingQ !== null) unrecognized.push(pendingQ);
    flushTitle();

    return { cards, unrecognized };
  }

  /*
   * Planification — SM-2 simplifié (algorithme documenté, sans dépendance).
   *
   * Chaque carte possède un état : { ease, interval, reps }.
   * - ease    : facteur de facilité, démarre à 2.5, jamais sous 1.3.
   * - interval: nombre de jours avant la prochaine révision.
   * - reps    : nombre de réussites consécutives.
   *
   * Quatre boutons : « À revoir » (0), « Difficile » (1), « Bien » (3), « Facile » (5).
   * Règle :
   *  - note < 3 (« À revoir », « Difficile ») : reps remis à 0, intervalle = 1 jour.
   *  - note >= 3 : reps + 1 ; intervalle = 1 jour (1re fois), 6 jours (2e fois),
   *    puis intervalle * ease (arrondi) pour les suivantes.
   *  - ease évolue : ease += 0.1 - (5 - note) * (0.08 + (5 - note) * 0.02), minimum 1.3.
   *
   * @param {{ease: number, interval: number, reps: number}} state
   * @param {0|1|3|5} grade
   * @returns {{ease: number, interval: number, reps: number}}
   */
  function schedule(state, grade) {
    var s = { ease: state.ease, interval: state.interval, reps: state.reps };
    if (grade < 3) {
      s.reps = 0;
      s.interval = 1;
    } else {
      s.reps += 1;
      if (s.reps === 1) s.interval = 1;
      else if (s.reps === 2) s.interval = 6;
      else s.interval = Math.max(1, Math.round(s.interval * s.ease));
    }
    s.ease = Math.max(1.3, s.ease + (0.1 - (5 - grade) * (0.08 + (5 - grade) * 0.02)));
    return s;
  }

  function dueDate(state, now) {
    return now + state.interval * 24 * 60 * 60 * 1000;
  }

  /*
   * Export CSV compatible Anki : séparateur tabulation, champs « Question », « Réponse » et « Source ».
   * - en-tête : Question\tRéponse\tSource
   * - chaque champ est entouré de guillemets, les guillemets internes sont doublés
   * - fins de ligne CRLF (recommandé pour Excel / import Anki)
   *
   * @param {Array<{question: string, answer: string, source?: {url?: string}}>} cards
   * @returns {string}
   */
  function toCsv(cards) {
    function field(value) {
      return '"' + String(value == null ? '' : value).replace(/"/g, '""') + '"';
    }
    var lines = ['Question\tRéponse\tSource'];
    cards.forEach(function (c) {
      var source = c.source && c.source.url ? c.source.url : '';
      lines.push(field(c.question) + '\t' + field(c.answer) + '\t' + field(source));
    });
    return lines.join('\r\n') + '\r\n';
  }

  /*
   * Règle métier : aucune carte sans source citée.
   * Retourne la liste des cartes dont la source (URL) est absente.
   *
   * @param {Array<{source?: {url?: string}}>} cards
   * @returns {Array} cartes invalides
   */
  function validateDeck(cards) {
    return (cards || []).filter(function (c) {
      return !c.source || !c.source.url;
    });
  }

  /*
   * Règle métier : aucune carte sans source n'est ajoutée à un jeu de données.
   * Retourne { ok: true, card } si la carte porte une source (URL), sinon
   * { ok: false, error } et la carte est refusée (non ajoutée).
   *
   * @param {Array} deck jeu de données (tableau de cartes, modifié si ok)
   * @param {{question: string, answer: string, source?: {url?: string}}} card
   */
  function addCardToDeck(deck, card) {
    if (!card || !card.source || !card.source.url) {
      return { ok: false, error: 'Carte refusée : aucune source citée (URL obligatoire).' };
    }
    deck.push(card);
    return { ok: true, card: card };
  }

  /*
   * Découpe une session de révision en deux files :
   * - due      : cartes dues (due <= now), triées par échéance croissante ;
   * - nouvelles: cartes jamais vues (reps === 0 && interval === 0), limitées à `newLimit`.
   * La file des nouvelles est affichée APRÈS les cartes dues.
   *
   * @param {Array} cards
   * @param {number} now timestamp ms
   * @param {number} newLimit limite de nouvelles cartes par session (>= 0)
   * @returns {{due: Array, nouvelles: Array}}
   */
  function splitSession(cards, now, newLimit) {
    var limite = Math.max(0, newLimit | 0);
    var due = (cards || [])
      .filter(function (c) { return c.due <= now; })
      .sort(function (a, b) { return a.due - b.due; });
    var nouvelles = (cards || [])
      .filter(function (c) { return c.due > now && c.reps === 0 && c.interval === 0; })
      .slice(0, limite);
    return { due: due, nouvelles: nouvelles };
  }

  /*
   * Journal de révision (append-only, localStorage côté navigateur).
   * Clé de stockage distincte de l'état des cartes ; aucune donnée personnelle hors de l'appareil.
   */
  var JOURNAL_KEY = 'flashcards_journal_v1';
  var JOURNAL_LIMIT = 5000;

  /**
   * Construit un événement de révision.
   * @returns {{date: string, sujet: string, carte: string, note: number, intervalle_avant: number, intervalle_apres: number, duree_secondes: number}}
   */
  function makeEvent(sujet, carte, note, intervalleAvant, intervalleApres, dureeSecondes, now) {
    return {
      date: new Date(now).toISOString(),
      sujet: sujet,
      carte: carte,
      note: note,
      intervalle_avant: intervalleAvant,
      intervalle_apres: intervalleApres,
      duree_secondes: Math.round(dureeSecondes)
    };
  }

  /**
   * Ajoute un événement en append-only. Ne réécrit jamais un événement passé.
   * Si la limite est atteinte, l'événement n'est PAS ajouté et full=true est
   * renvoyé : les plus anciens sont proposés à l'export, jamais supprimés seuls.
   */
  function appendEvent(journal, event, limit) {
    var limite = limit || JOURNAL_LIMIT;
    var j = (journal || []).slice();
    if (j.length >= limite) {
      return { journal: j, full: true };
    }
    j.push(event);
    return { journal: j, full: false };
  }

  /* Persistance testable : storage est un objet type localStorage. */
  function loadJournal(storage) {
    try {
      var raw = storage.getItem(JOURNAL_KEY);
      if (!raw) return [];
      var parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      return [];
    }
  }

  function saveJournal(storage, journal) {
    storage.setItem(JOURNAL_KEY, JSON.stringify(journal || []));
  }

  /*
   * Statistiques de progression (pures, testables).
   * - maitrisee : intervalle >= seuilMaitrise (défaut 21 jours)
   * - aRevoir   : due <= now
   * - courbe hebdomadaire (semaine ISO) : réponses et taux de bonnes réponses (note >= 3)
   */
  function computeStats(cards, journal, now, seuilMaitrise) {
    var seuil = seuilMaitrise || 21;
    var parSujet = {};
    (cards || []).forEach(function (c) {
      var slug = c.sujet || 'import';
      if (!parSujet[slug]) parSujet[slug] = { cartes: 0, maitrisees: 0, aRevoir: 0 };
      parSujet[slug].cartes++;
      if (c.interval >= seuil) parSujet[slug].maitrisees++;
      if (c.due <= now) parSujet[slug].aRevoir++;
    });
    var semaines = {};
    (journal || []).forEach(function (ev) {
      if (ev.note === undefined || !ev.date) return;
      var cle = semaineISO(new Date(ev.date));
      if (!semaines[cle]) semaines[cle] = { reponses: 0, bonnes: 0 };
      semaines[cle].reponses++;
      if (ev.note >= 3) semaines[cle].bonnes++;
    });
    var courbe = Object.keys(semaines).sort().map(function (cle) {
      var s = semaines[cle];
      return { semaine: cle, reponses: s.reponses, tauxBonnes: s.reponses ? Math.round((s.bonnes / s.reponses) * 100) : 0 };
    });
    return { parSujet: parSujet, courbe: courbe, total: (journal || []).length };
  }

  // Label de semaine ISO : AAAA-Www (ex. 2026-W51)
  function semaineISO(d) {
    var date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    var jour = date.getUTCDay() || 7;
    date.setUTCDate(date.getUTCDate() + 4 - jour);
    var annee = date.getUTCFullYear();
    var num = Math.ceil(((date - new Date(Date.UTC(annee, 0, 1))) / 86400000 + 1) / 7);
    return annee + '-W' + (num < 10 ? '0' + num : num);
  }

  /*
   * Export CSV du journal : séparateur « ; », en-tête fixe, CRLF.
   * Le BOM UTF-8 est ajouté au téléchargement (Blob), pas ici.
   */
  function journalToCsv(events) {
    function champ(v) {
      return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
    }
    var lignes = ['date;sujet;carte;note;intervalle_avant;intervalle_apres;duree_secondes'];
    (events || []).forEach(function (e) {
      lignes.push([e.date, e.sujet, e.carte, e.note, e.intervalle_avant, e.intervalle_apres, e.duree_secondes]
        .map(champ).join(';'));
    });
    return lignes.join('\r\n') + '\r\n';
  }

  /* Export JSON complet : journal + état des cartes. */
  function exportStateJson(cards, journal) {
    return JSON.stringify({ version: 1, exporte_le: new Date().toISOString(), cartes: cards || [], journal: journal || [] }, null, 2);
  }

  /*
   * Validation d'un fichier JSON d'import.
   * @returns {{ok: boolean, error?: string, data?: {cartes: Array, journal: Array}}}
   */
  function validateImportJson(text) {
    var obj;
    try {
      obj = JSON.parse(text);
    } catch (e) {
      return { ok: false, error: 'Fichier JSON invalide : ' + e.message };
    }
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
      return { ok: false, error: 'Fichier invalide : objet attendu à la racine.' };
    }
    if (!Array.isArray(obj.cartes) || !Array.isArray(obj.journal)) {
      return { ok: false, error: 'Fichier invalide : champs « cartes » et « journal » (tableaux) requis.' };
    }
    for (var i = 0; i < obj.cartes.length; i++) {
      var c = obj.cartes[i];
      if (!c || typeof c.question !== 'string' || typeof c.answer !== 'string') {
        return { ok: false, error: 'Carte invalide à l\'index ' + i + ' (question/réponse requises).' };
      }
    }
    for (var j = 0; j < obj.journal.length; j++) {
      var ev = obj.journal[j];
      if (!ev || typeof ev.date !== 'string' || typeof ev.note !== 'number') {
        return { ok: false, error: 'Événement invalide à l\'index ' + j + ' (date et note requises).' };
      }
    }
    return { ok: true, data: { cartes: obj.cartes, journal: obj.journal } };
  }

  /*
   * Réinitialisation (jamais automatique, toujours volontaire).
   * - resetCardsState(cards, slug|null) : remet à zéro l'état de révision
   *   (ease 2.5, interval 0, reps 0, due = now) des cartes du sujet (ou de
   *   toutes si slug est null). Les cartes de data/*.js ne sont jamais effacées.
   * - makeResetEvent(niveau, now) : événement « reset » pour le journal.
   */
  function resetCardsState(cards, slug, now) {
    var t = now || Date.now();
    return (cards || []).map(function (c) {
      if (slug && c.sujet !== slug) return c;
      var copie = {};
      for (var k in c) { if (Object.prototype.hasOwnProperty.call(c, k)) copie[k] = c[k]; }
      copie.ease = 2.5;
      copie.interval = 0;
      copie.reps = 0;
      copie.due = t;
      return copie;
    });
  }

  function makeResetEvent(niveau, now) {
    return {
      date: new Date(now || Date.now()).toISOString(),
      sujet: '',
      carte: '',
      note: -1,
      intervalle_avant: 0,
      intervalle_apres: 0,
      duree_secondes: 0,
      reset: niveau
    };
  }

  /*
   * Mode QCM.
   * Une carte QCM valide a : bonne_reponse, exactement 3 distracteurs
   * (uniques, différents de la bonne réponse), une explication non vide,
   * et 4 réponses de longueur voisine (écart max 30 %).
   * Une carte sans ces champs reste utilisable en mode « carte » classique.
   */
  function validateQcmCard(card) {
    var erreurs = [];
    if (!card || typeof card.bonne_reponse !== 'string' || !card.bonne_reponse.trim()) {
      erreurs.push('bonne_reponse absente');
    }
    var d = card && card.distracteurs;
    if (!Array.isArray(d) || d.length !== 3) {
      erreurs.push('exactement 3 distracteurs requis');
    } else {
      var tous = d.concat([card.bonne_reponse || '']);
      var vus = {};
      tous.forEach(function (t) {
        var k = String(t).trim().toLowerCase();
        if (vus[k]) erreurs.push('réponses en double : « ' + t + ' »');
        vus[k] = true;
      });
      d.forEach(function (t) {
        if (String(t).trim().toLowerCase() === String(card.bonne_reponse || '').trim().toLowerCase()) {
          erreurs.push('un distracteur est identique à la bonne réponse');
        }
      });
      // longueur voisine : écart max 30 % entre la plus courte et la plus longue
      var longueurs = tous.map(function (t) { return String(t).length; });
      var min = Math.min.apply(null, longueurs), max = Math.max.apply(null, longueurs);
      if (min > 0 && (max - min) / min > 0.30) {
        erreurs.push('longueurs de réponses trop inégales (écart > 30 %)');
      }
    }
    if (!card || typeof card.explication !== 'string' || !card.explication.trim()) {
      erreurs.push('explication absente');
    }
    return { ok: erreurs.length === 0, errors: erreurs };
  }

  function estQcm(card) {
    return !!(card && Array.isArray(card.distracteurs) && card.distracteurs.length === 3 && card.bonne_reponse);
  }

  /* Mélange Fisher-Yates avec rng injectable (testable). */
  function shuffle(arr, rng) {
    var r = rng || Math.random;
    var a = (arr || []).slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(r() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  /* Construit les 4 options d'un QCM, mélangées à chaque affichage. */
  function qcmOptions(card, rng) {
    var options = [{ texte: card.bonne_reponse, bonne: true }];
    (card.distracteurs || []).forEach(function (d) {
      options.push({ texte: d, bonne: false });
    });
    return shuffle(options, rng);
  }

  return { parseText, schedule, dueDate, toCsv, validateDeck, addCardToDeck, splitSession,
    JOURNAL_KEY, JOURNAL_LIMIT, makeEvent, appendEvent, loadJournal, saveJournal,
    computeStats, semaineISO, journalToCsv, exportStateJson, validateImportJson,
    resetCardsState, makeResetEvent, validateQcmCard, estQcm, shuffle, qcmOptions };
});
