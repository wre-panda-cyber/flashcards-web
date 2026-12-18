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

  return { parseText };
});
