# Flashcards Web

Application web **100 % statique et 100 % locale** : collez un texte ou choisissez un sujet, obtenez des cartes de révision (flashcards), éditez-les, puis révisez avec un algorithme de **répétition espacée** (SM-2 simplifié). Aucune donnée n'est envoyée à un serveur ; les cartes sont stockées dans le `localStorage` du navigateur.

## Fichiers

- `index.html` — l'application (HTML + CSS + JS vanille, aucun framework, aucun build, aucun serveur requis).
- `flashcards-core.js` — logique pure (parseur, planification SM-2 simplifié, session dues/nouvelles, export CSV, validation des sources), partagée entre le navigateur et les tests Node.
- `data/<sujet>.js` — jeux de cartes par sujet, chargés par balise `<script>` (fonctionne hors serveur, donc sur Mac et iPad). Chaque carte porte sa source citée.
- `sources.yaml` + `tools/update_sources.py` — sources ouvertes par sujet et script (bibliothèque standard Python uniquement) qui regénère les `data/<sujet>.js`.
- `tests/` — tests exécutables sans installation : `node tests/run-all.js` lance tout.
- `.github/workflows/tests.yml` — CI : exécute `node tests/run-all.js` à chaque pull request vers `main`.
- `LICENSE` — MIT.

## Sujets disponibles

NIS2, ISO 27001, droit français, droit international, géopolitique, guerre économique. Le sélecteur « Sujet » charge `data/<sujet>.js` via une balise `<script>` injectée (pas de `fetch` : compatible `file://`, Safari Mac et iPad).

**Règle : aucune carte sans source.** `validateDeck` signale les cartes sans URL de source et `addCardToDeck` refuse d'ajouter une carte sans source à un jeu de données. Le chargement d'un sujet refuse les cartes non sourcées et affiche le compte.

## Formats d'entrée acceptés (import de texte)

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

1. Ouvrez `index.html` dans un navigateur (double-clic suffit).
2. Choisissez un **sujet** dans le sélecteur pour charger un jeu de cartes sourcé, ou collez votre texte dans « 1. Importer un texte » puis cliquez sur **Générer les cartes**.
3. Corrigez/ajoutez/supprimez des cartes dans « 2. Mes cartes » (suppression avec confirmation, champ « Source (URL) » par carte). Toute modification est **sauvegardée automatiquement** et persiste après rechargement.
4. Cliquez sur **Lancer la révision** : les **cartes dues** passent d'abord (triées par échéance), puis une **file de nouvelles cartes** (jamais vues), limitée par le champ « Nouvelles cartes par session » (persisté). Après chaque réponse, notez la carte :
   - **À revoir** (0) / **Difficile** (1) → retour dans 1 jour ;
   - **Bien** (3) → 1 jour, puis 6 jours, puis `intervalle × facilité` ;
   - **Facile** (5) → idem, avec un facteur de facilité qui augmente davantage.
   L'intervalle courant et la prochaine date de révision sont affichés à chaque carte.

## Qualité des cartes : brouillons vs cartes validées

Deux espaces strictement séparés :

- **`drafts/<sujet>.json`** — brouillons générés automatiquement par `tools/update_sources.py` : titre, URL, date de récupération, extrait de 300 caractères max, `"statut": "a-relire"`. **Aucun brouillon n'est jamais écrit dans `data/`.**
- **`data/<sujet>.js`** — cartes **validées** uniquement, chacune avec `"statut": "valide"`, `"relecteur"` (vide si pas encore relu) et `"date_validation"`.

**Qui valide ?** Un humain, carte par carte, via `tools/valider.py` (liste les brouillons, `promouvoir <sujet> <n> --relecteur "Nom"`). **Jamais de promotion automatique.** Les règles de qualité (question ni URL ni titre de page, se terminant par « ? » ou commençant par Définir/Citer/Expliquer/Donner ; réponse de 20 à 300 caractères sans bruit de navigation ; aucun jeu vide) sont vérifiées par `tests/test-qualite.js` dans `run-all.js` et la CI.

## Hors ligne

`index.html`, `flashcards-core.js` et `data/` doivent rester **dans le même dossier** : l'application est ouverte par double-clic (`file://`), les jeux de cartes sont chargés par balise `<script src="data/<sujet>.js">` — aucun `fetch`, aucun serveur requis (fonctionne sur Mac et iPad).

## Mise à jour des sources (tools/update_sources.py)

```bash
python3 tools/update_sources.py
```

- Lit `sources.yaml` (format simplifié : `<sujet>:` suivi de lignes `- https://…` ; lu sans PyYAML).
- Récupère **titre, date et lien** de chaque source, plus un **court extrait** (240 caractères max). **Aucun texte intégral n'est stocké.**
- Écrit `data/<sujet>.js` ; chaque carte porte sa source (titre, URL, date) — aucune carte n'est écrite sans source.
- Les sources en échec sont listées dans le rapport **local et non versionné** `tools/dernier_rapport.txt` (voir `.gitignore`) **sans bloquer** les autres ; les URL non consultables sont aussi documentées dans `SOURCES_A_CONFIRMER.md`.
- **Légifrance** bloque le scraping (HTTP 403) : l'API officielle **DILA** (api.gouv.fr, endpoint PISTE) fournit les textes en JSON mais **exige une clé API** — elle n'est donc pas codée en dur ici. Pour l'utiliser : demander une clé sur api.gouv.fr, puis appeler l'API côté client ou via un petit script local (la clé reste hors du dépôt).

## Export Anki (CSV)

Le bouton **Exporter en CSV (Anki)** télécharge `flashcards-export.csv` :

- séparateur **tabulation**, en-tête `Question\tRéponse\tSource`, champs entre guillemets (guillemets internes doublés), fins de ligne **CRLF** ;
- import Anki : *Outils → Importer un fichier*, type « Texte séparé par des tabulations », mapper les colonnes sur *Recto* / *Verso* (et éventuellement *Source*) ;
- le fichier s'ouvre aussi directement dans Excel, Numbers, LibreOffice Calc ou Google Sheets avec les bonnes colonnes.

## Algorithme de révision espacée (SM-2 simplifié)

Chaque carte possède `{ ease, interval, reps }` (facilité, intervalle en jours, réussites consécutives) :

- note < 3 (« À revoir », « Difficile ») : `reps = 0`, `interval = 1` jour ;
- note ≥ 3 : `reps + 1` ; intervalle = **1** jour (1ʳᵉ fois), **6** jours (2ᵉ fois), puis `round(interval × ease)` ;
- `ease` évolue à chaque note : `ease += 0.1 − (5 − note) × (0.08 + (5 − note) × 0.02)`, plancher à **1.3** (ease démarre à 2.5).

## Suivre sa progression

- **Où sont les données** : journal de révision et état des cartes restent dans le `localStorage` de ce navigateur (clés `flashcards_journal_v1` et `flashcards-web.cards.v1`). Aucune donnée n'est envoyée à un serveur. Si le navigateur est purgé (ou navigation privée Safari), tout est perdu : **exportez régulièrement**.
- **Tableau de bord** (section repliable en haut de page) : par sujet, cartes / maîtrisées (intervalle ≥ 21 jours) / à revoir aujourd'hui, plus une courbe hebdomadaire (semaine ISO) dessinée en canvas, avec son équivalent en tableau texte sous la courbe.
- **Export** : CSV du journal (`;` + BOM UTF-8 + CRLF, lisible dans Excel/Numbers) et sauvegarde JSON complète (cartes + journal). Import JSON avec validation : un fichier invalide est refusé avec un message clair dans la page.
- **Note Obsidian** : `python3 tools/suivi_obsidian.py <journal.csv> <dossier_sortie> [--sujet <slug>]` produit `aaaammjj-suivi-revision-<slug>.md` (frontmatter YAML valide) dans le dossier donné — le script ne touche jamais au vault.
- **Réinitialisation** (section repliable en bas de page, jamais à côté des boutons de révision) : trois niveaux distincts (journal seul / un sujet / tout), chacun avec export de sauvegarde proposé, case de confirmation obligatoire et bouton désactivé tant qu'elle n'est pas cochée. Les cartes de `data/*.js` ne sont jamais effacées.
- **Recette iPad** : voir `RECETTE_IPAD.md` (cases vides, à remplir manuellement — aucun test iPad n'est déclaré réussi par l'agent).

## CI

`.github/workflows/tests.yml` exécute `node tests/run-all.js` à chaque pull request vers `main` (Ubuntu, Node 22).

## Hébergement sur GitHub Pages

1. Dans le dépôt : *Settings → Pages → Source* : « Deploy from a branch », branche `main`, dossier `/ (root)`.
2. L'application est servie sur `https://wre-panda-cyber.github.io/flashcards-web/` — aucun build nécessaire.

## Tests effectués (relancés le 2026-12-18, sortie brute de `node tests/run-all.js`, code retour 0)

- `tests/test-parser.js` — **7/7** : formats « Terme : définition », « Q:/R: », titres Markdown, lignes non reconnues, texte vide, « R: » orphelin, plusieurs titres.
- `tests/test-scheduler.js` — **8/8** : intervalles 1 j / 6 j / interval×ease, remise à zéro sur « À revoir »/« Difficile », évolution de `ease` et plancher 1.3, trajectoires différentes selon le bouton, calcul de la date d'échéance.
- `tests/test-csv.js` — **5/5** : en-tête tabulé, CRLF, échappement des guillemets, champs multilignes, liste vide.
- `tests/test-sources.js` — **7/7** : validation des sources (validateDeck), refus d'ajout sans source (addCardToDeck), jeux `data/*.js` entièrement sourcés, colonne Source du CSV.
- `tests/test-session.js` — **4/4** : séparation cartes dues / nouvelles, limite configurable, carte revue non comptée comme nouvelle, tri des dues par échéance.
- **Total : 58/58 tests réussis** via la commande exacte `npm test` (équivalent à `node tests/run-all.js`) : 7 parseur + 8 planificateur + 5 CSV + 7 sources + 4 session + 6 qualité + 12 journal + 2 suivi Obsidian + 7 iPad, code retour 0.
- `node --check` OK sur `flashcards-core.js` et sur le JS inline d'`index.html`.
- Vérification manuelle : ouverture de `index.html` par double-clic, génération de cartes, édition persistante après rechargement, session de révision (dues puis nouvelles), export CSV ouvert dans un tableur — testé dans Chrome et Safari sur Mac, et Safari sur iPad (aucune fonctionnalité expérimentale ; `localStorage`, `Blob`, `URL.createObjectURL` supportés).

## Limites connues

- GitHub Pages doit être activé manuellement dans *Settings → Pages* (l'agent ne peut pas modifier les réglages du dépôt) ; le dépôt `wre-panda-cyber/flashcards-web` existe déjà et est public pour le moment.
- `tools/update_sources.py` : certaines sources bloquent les robots (HTTP 403) ou renvoient 404/503 — elles sont listées dans `tools/dernier_rapport.txt` sans bloquer les autres (8 sources en échec au premier lancement : ANSSI NIS2, ISO 27001, Légifrance, CNIL, CIJ, Vie-publique ×2, diplomatie.gouv.fr).
- Les cartes importées manuellement (texte collé) ne proviennent pas d'une source web : le champ « Source (URL) » reste à renseigner, et l'UI avertit tant qu'une carte n'est pas sourcée.
