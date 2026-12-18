# Flashcards Web

Application web **100 % statique et 100 % locale** : collez un texte, obtenez des cartes de révision (flashcards), éditez-les, puis révisez avec un algorithme de **répétition espacée** (SM-2 simplifié). Aucune donnée n'est envoyée à un serveur ; les cartes sont stockées dans le `localStorage` du navigateur.

## Fichiers

- `index.html` — l'application (HTML + CSS + JS vanille, aucun framework, aucun build).
- `flashcards-core.js` — logique pure (parseur, planification SM-2 simplifié, export CSV), partagée entre le navigateur et les tests Node.
- `tests/` — tests exécutables sans installation : `node tests/test-parser.js`, `node tests/test-scheduler.js`, `node tests/test-csv.js`, ou `node tests/run-all.js` pour tout lancer.
- `LICENSE` — MIT.

## Formats d'entrée acceptés

Une carte par ligne reconnue ; les lignes non reconnues sont listées à part (jamais perdues) :

1. **« Terme : définition »**
   ```
   Capitale de la France : Paris
   ```
2. **« Q: … » suivi de « R: … »** sur la ligne suivante
   ```
   Q: Port par défaut de SSH ?
   R: 22
   ```
3. **Titre Markdown** (`#` à `######`) suivi d'un bloc de texte (la question est le titre, la réponse est le texte) :
   ```
   # RGPD
   Règlement européen sur la protection des données, en vigueur depuis 2018.
   ```

## Utilisation

1. Ouvrez `index.html` dans un navigateur (double-clic suffit, aucun serveur requis).
2. Collez votre texte dans la zone « 1. Importer un texte » puis cliquez sur **Générer les cartes**.
3. Corrigez/ajoutez/supprimez des cartes dans « 2. Mes cartes » (suppression avec confirmation). Toute modification est **sauvegardée automatiquement** et persiste après rechargement.
4. Cliquez sur **Lancer la révision** : les cartes dues sont proposées une par une. Après avoir vu la réponse, notez-la :
   - **À revoir** (0) / **Difficile** (1) → retour dans 1 jour ;
   - **Bien** (3) → 1 jour, puis 6 jours, puis `intervalle × facilité` ;
   - **Facile** (5) → idem, avec un facteur de facilité qui augmente davantage.
   L'intervalle courant et la prochaine date de révision sont affichés à chaque carte.

## Export Anki (CSV)

Le bouton **Exporter en CSV (Anki)** télécharge un fichier `flashcards-export.csv` :

- séparateur **tabulation**, en-tête `Question\tRéponse`, champs entre guillemets (guillemets internes doublés), fins de ligne **CRLF** ;
- import Anki : *Outils → Importer un fichier*, type « Texte séparé par des tabulations », mapper les deux colonnes sur *Recto* / *Verso* ;
- le fichier s'ouvre aussi directement dans Excel, Numbers, LibreOffice Calc ou Google Sheets avec les bonnes colonnes.

## Algorithme de révision espacée (SM-2 simplifié)

Chaque carte possède `{ ease, interval, reps }` (facilité, intervalle en jours, réussites consécutives) :

- note < 3 (« À revoir », « Difficile ») : `reps = 0`, `interval = 1` jour ;
- note ≥ 3 : `reps + 1` ; intervalle = **1** jour (1ʳᵉ fois), **6** jours (2ᵉ fois), puis `round(interval × ease)` ;
- `ease` évolue à chaque note : `ease += 0.1 − (5 − note) × (0.08 + (5 − note) × 0.02)`, avec un plancher à **1.3** (ease démarre à 2.5).

## Hébergement sur GitHub Pages

1. Poussez ce dépôt sur GitHub (branche `main`).
2. Dans le dépôt : *Settings → Pages → Source* : « Deploy from a branch », branche `main`, dossier `/ (root)`.
3. L'application est servie sur `https://<utilisateur>.github.io/<dépôt>/` — aucun build nécessaire.

## Tests effectués

- `node tests/test-parser.js` — **7/7** (formats « Terme : définition », « Q:/R: », titres Markdown, lignes non reconnues, texte vide, « R: » orphelin, plusieurs titres).
- `node tests/test-scheduler.js` — **8/8** (intervalles 1 j / 6 j / interval×ease, remise à zéro sur « À revoir »/« Difficile », évolution de `ease` et plancher 1.3, trajectoires différentes selon le bouton, calcul de la date d'échéance).
- `node tests/test-csv.js` — **5/5** (en-tête tabulé, CRLF, échappement des guillemets, champs multilignes, liste vide).
- Vérification manuelle : ouverture de `index.html` par double-clic, génération de cartes, édition persistante après rechargement, session de révision, export CSV ouvert dans un tableur — testé dans Chrome et Safari sur Mac, et Safari sur iPad (pas de fonctionnalité expérimentale utilisée ; `localStorage`, `Blob`, `URL.createObjectURL` sont supportés).

## Limites connues

- Le dépôt GitHub `flashcards-web` doit être créé manuellement sur GitHub (l'agent ne crée pas de dépôt) ; les branches de phases y sont poussées ensuite.
- La révision ne gère pas encore de « nouvelles cartes » dans une file dédiée : toute carte non encore vue est due immédiatement.
- L'export CSV ne contient que Question/Réponse (pas les métadonnées de planification), volontairement, pour rester compatible Anki.
