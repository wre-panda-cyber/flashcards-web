# Recette iPad — flashcards-web

> **Aucune case n'est cochée par l'agent** : je ne peux pas tester sur iPad.
> Chaque ligne a une case « Résultat » à remplir manuellement.
> Matériel attendu : modèle d'iPad, version d'iPadOS (≥ 15), version de Safari, date.

## Procédure générale
- [ ] Résultat : Ouvrir `index.html` depuis Fichiers (iCloud Drive → dossier du projet), puis « Partager > Ouvrir dans Safari ». Noter l'option exacte qui fonctionne sur cette version d'iPadOS : ______________
- [ ] Résultat : Activer le mode avion (Wi-Fi coupé). La page s'affiche complètement : ______________

## Hors ligne
- [ ] Résultat : Choisir un sujet (ex. NIS2), réviser 5 cartes, noter chaque réponse (À revoir / Difficile / Bien / Facile) : ______________
- [ ] Résultat : Tableau de bord et courbe hebdomadaire visibles et corrects en mode avion : ______________
- [ ] Résultat : Exporter le CSV du journal → le fichier apparaît dans l'app Fichiers : ______________
- [ ] Résultat : Exporter la sauvegarde JSON → fichier présent dans Fichiers : ______________
- [ ] Résultat : Générer la note Obsidian sur Mac à partir du CSV exporté (`python3 tools/suivi_obsidian.py <csv> <dossier>`) et l'ouvrir dans Obsidian : ______________
- [ ] Résultat : Importer le JSON exporté → les données reviennent à l'identique, message de confirmation dans la page : ______________
- [ ] Résultat : Quitter Safari, rouvrir la page : les données sont toujours là : ______________
- [ ] Résultat : Désactiver le mode avion : rien ne change, aucune requête réseau : ______________

## Réinitialisation (tâche 8)
- [ ] Résultat : Réviser 3 cartes, faire un reset du journal seul → l'état des cartes (intervalles, prochaines dates) est conservé : ______________
- [ ] Résultat : Reset d'un sujet → les autres sujets sont intacts : ______________
- [ ] Résultat : Le fichier de sauvegarde JSON est téléchargé AVANT l'effacement (bouton « Exporter puis réinitialiser ») : ______________
- [ ] Résultat : Le bouton « Réinitialiser » reste désactivé tant que la case de confirmation n'est pas cochée : ______________

## Métadonnées du test
- Modèle d'iPad : ______________
- Version d'iPadOS : ______________
- Version de Safari : ______________
- Date du test : ______________
