#!/usr/bin/env python3
"""Génère une note Markdown de suivi à partir du CSV exporté du journal.

Bibliothèque standard uniquement. Le script ne touche JAMAIS au vault Obsidian :
il écrit uniquement dans le dossier passé en argument.

Usage :
  python3 tools/suivi_obsidian.py <journal.csv> <dossier_sortie> [--sujet <slug>]

Produit : <dossier_sortie>/aaaammjj-suivi-revision-<slug>.md
avec frontmatter YAML valide (type, description entre guillemets, domaine,
sujet, tags, date, etat).
"""

import csv
import sys
from collections import defaultdict
from datetime import date, datetime
from pathlib import Path

ENTETES = ["date", "sujet", "carte", "note", "intervalle_avant", "intervalle_apres", "duree_secondes"]


def semaine_iso(d):
    return f"{d.isocalendar()[0]}-W{d.isocalendar()[1]:02d}"


def lire_csv(chemin):
    with open(chemin, encoding="utf-8-sig", newline="") as f:
        lecteur = csv.DictReader(f, delimiter=";")
        for ligne in lecteur:
            yield ligne


def analyser(csv_path):
    par_sujet = defaultdict(lambda: {"reponses": 0, "bonnes": 0, "cartes": set()})
    semaines = defaultdict(lambda: {"reponses": 0, "bonnes": 0})
    dernieres = {}
    for ligne in lire_csv(csv_path):
        sujet = ligne.get("sujet") or "import"
        try:
            note = int(ligne.get("note", "0"))
        except ValueError:
            note = 0
        try:
            dt = datetime.fromisoformat((ligne.get("date") or "").replace("Z", "+00:00"))
        except ValueError:
            continue
        s = par_sujet[sujet]
        s["reponses"] += 1
        s["cartes"].add(ligne.get("carte", ""))
        if note >= 3:
            s["bonnes"] += 1
        w = semaines[semaine_iso(dt.date())]
        w["reponses"] += 1
        if note >= 3:
            w["bonnes"] += 1
        if sujet not in dernieres or dt > dernieres[sujet]:
            dernieres[sujet] = dt
    return par_sujet, semaines, dernieres


def note_markdown(par_sujet, semaines, dernieres, slug, aujourdhui):
    sujet = slug or "tous-sujets"
    lignes = [
        "---",
        'type: "suivi-revision"',
        'description: "Suivi de révision flashcards généré depuis le journal exporté (données fictives ou locales)."',
        'domaine: "apprentissage"',
        f'sujet: "{sujet}"',
        'tags: ["flashcards", "revision", "suivi"]',
        f'date: "{aujourdhui.isoformat()}"',
        'etat: "brouillon"',
        "---",
        "",
        f"# Suivi de révision — {sujet}",
        "",
        "## Tableau par sujet",
        "",
        "| Sujet | Réponses | Taux de bonnes réponses | Dernière session |",
        "|---|---|---|---|",
    ]
    for s in sorted(par_sujet):
        p = par_sujet[s]
        taux = f"{round(100 * p['bonnes'] / p['reponses'])} %" if p["reponses"] else "—"
        dern = dernieres[s].strftime("%Y-%m-%d %H:%M") if s in dernieres else "—"
        lignes.append(f"| {s} | {p['reponses']} | {taux} | {dern} |")
    lignes += [
        "",
        "## Courbe hebdomadaire (texte)",
        "",
        "| Semaine ISO | Réponses | Taux de bonnes réponses |",
        "|---|---|---|",
    ]
    for w in sorted(semaines):
        s = semaines[w]
        taux = f"{round(100 * s['bonnes'] / s['reponses'])} %" if s["reponses"] else "—"
        lignes.append(f"| {w} | {s['reponses']} | {taux} |")
    if dernieres:
        derniere = max(dernieres.values())
        lignes += ["", f"Dernière session enregistrée : {derniere.strftime('%Y-%m-%d %H:%M')}.", ""]
    else:
        lignes += ["", "Aucune session enregistrée dans ce fichier.", ""]
    return "\n".join(lignes)


def main(argv):
    if len(argv) < 3:
        print(__doc__)
        return 1
    csv_path = Path(argv[1])
    out_dir = Path(argv[2])
    slug = "tous-sujets"
    if "--sujet" in argv:
        slug = argv[argv.index("--sujet") + 1]
    if not csv_path.exists():
        print(f"CSV introuvable : {csv_path}", file=sys.stderr)
        return 1
    out_dir.mkdir(parents=True, exist_ok=True)
    par_sujet, semaines, dernieres = analyser(csv_path)
    aujourdhui = date.today()
    nom = f"{aujourdhui.strftime('%Y%m%d')}-suivi-revision-{slug}.md"
    chemin = out_dir / nom
    chemin.write_text(note_markdown(par_sujet, semaines, dernieres, slug, aujourdhui), encoding="utf-8")
    print(f"Note écrite : {chemin}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
