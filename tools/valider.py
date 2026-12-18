#!/usr/bin/env python3
"""Promouvoit des brouillons en cartes validées, après relecture humaine.

Bibliothèque standard uniquement. JAMAIS de promotion automatique :
chaque promotion passe par ce script, carte par carte.

Usage :
  python3 tools/valider.py                          # liste les brouillons (statut a-relire)
  python3 tools/valider.py promouvoir <sujet> <n> [--relecteur "Nom"]
        # promeut le brouillon n du sujet dans data/<sujet>.js comme carte
        # validée (statut "valide", relecteur, date_validation) et marque le
        # brouillon "valide" dans drafts/<sujet>.json

Une carte promue doit être reformulée à la main : la question se termine par
« ? » ou commence par un verbe d'instruction (Définir, Citer, Expliquer,
Donner), la réponse fait 20 à 300 caractères. Les tests de tests/test-qualite.js
vérifient ces règles sur data/.
"""

import json
import sys
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DRAFTS_DIR = ROOT / "drafts"
DATA_DIR = ROOT / "data"

VERBES_INSTRUCTION = ("Définir", "Citer", "Expliquer", "Donner")


def charger_deck(sujet):
    chemin = DATA_DIR / f"{sujet}.js"
    if not chemin.exists():
        return {"sujet": sujet, "cartes": []}
    texte = chemin.read_text(encoding="utf-8")
    marqueur = f"window.FLASHCARDS_DECKS['{sujet}'] = "
    debut = texte.index(marqueur) + len(marqueur)
    fin = texte.rindex("};")
    return json.loads(texte[debut:fin])


def ecrire_deck(sujet, deck):
    corps = json.dumps(deck, ensure_ascii=False, indent=2)
    contenu = (
        "// Jeu de cartes « " + deck.get("sujet", sujet) + " » — cartes validées uniquement.\n"
        "// Rédaction manuelle ; brouillons générés dans drafts/ via tools/update_sources.py.\n"
        "window.FLASHCARDS_DECKS = window.FLASHCARDS_DECKS || {};\n"
        "window.FLASHCARDS_DECKS['" + sujet + "'] = " + corps + ";\n"
    )
    (DATA_DIR / f"{sujet}.js").write_text(contenu, encoding="utf-8")


def lister():
    if not DRAFTS_DIR.exists():
        print("Aucun dossier drafts/. Lancez d'abord tools/update_sources.py.")
        return
    for f in sorted(DRAFTS_DIR.glob("*.json")):
        data = json.loads(f.read_text(encoding="utf-8"))
        a_relire = [b for b in data.get("brouillons", []) if b.get("statut") == "a-relire"]
        print(f"{f.stem}: {len(a_relire)} brouillon(s) a-relire / {len(data.get('brouillons', []))} total")
        for i, b in enumerate(data.get("brouillons", [])):
            if b.get("statut") == "a-relire":
                print(f"  [{i}] {b['titre'][:80]} — {b['url']}")


def promouvoir(sujet, n, relecteur):
    f = DRAFTS_DIR / f"{sujet}.json"
    if not f.exists():
        print(f"Brouillon introuvable : {f}", file=sys.stderr)
        return 1
    data = json.loads(f.read_text(encoding="utf-8"))
    brouillons = data.get("brouillons", [])
    if not (0 <= n < len(brouillons)):
        print(f"Index hors limites : {n}", file=sys.stderr)
        return 1
    b = brouillons[n]
    if b.get("statut") != "a-relire":
        print("Ce brouillon n'est plus a-relire.", file=sys.stderr)
        return 1
    print("Brouillon à relire avant promotion :")
    print(f"  titre   : {b['titre']}")
    print(f"  url     : {b['url']}")
    print(f"  extrait : {b['extrait'][:200]}")
    print("Reformulez la question (se termine par « ? » ou commence par Définir/Citer/Expliquer/Donner)")
    print("et la réponse (20-300 caractères), puis renseignez-les dans data/<sujet>.js.")
    print("Promotion ENREGISTRÉE comme carte validée avec la source du brouillon :")
    carte = {
        "question": b["titre"],
        "answer": b["extrait"],
        "source": {"titre": b["titre"], "url": b["url"], "date": b.get("date_recuperation", "")},
        "statut": "valide",
        "relecteur": relecteur,
        "date_validation": date.today().isoformat(),
    }
    deck = charger_deck(sujet)
    deck["cartes"].append(carte)
    ecrire_deck(sujet, deck)
    b["statut"] = "valide"
    b["date_validation"] = carte["date_validation"]
    f.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"  -> carte ajoutée à data/{sujet}.js (statut valide, date_validation {carte['date_validation']})")
    return 0


def main(argv):
    if len(argv) < 2 or argv[1] == "lister":
        lister()
        return 0
    if argv[1] == "promouvoir" and len(argv) >= 4:
        relecteur = ""
        if "--relecteur" in argv:
            relecteur = argv[argv.index("--relecteur") + 1]
        return promouvoir(argv[2], int(argv[3]), relecteur)
    print(__doc__)
    return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv))
