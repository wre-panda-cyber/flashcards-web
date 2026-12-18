#!/usr/bin/env python3
"""Ajoute une carte à un jeu data/<slug>.js depuis un fichier YAML de carte.

Bibliothèque standard uniquement. Vérifications avant ajout :
- la carte a une source (URL) — une carte sans source est REFUSÉE ;
- l'URL figure dans sources.yaml ;
- l'URL répond HTTP 200 ou 202 (testée à l'ajout, date du jour notée) ;
- la question est en français (heuristique : se termine par « ? » ou commence
  par un verbe d'instruction français) ;
- la réponse fait 20 à 300 caractères.

Usage :
  python3 tools/add_card.py <slug> <carte.yaml>

Format de carte.yaml :
  question: "..."
  answer: "..."
  source_titre: "..."
  source_url: "https://..."
  source_date: "AAAA-MM-JJ"
  langue_origine: fr
  titre_original: "..."
"""

import json
import re
import sys
import urllib.request
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data"
SOURCES_YAML = ROOT / "sources.yaml"

VERBES = ("Définir", "Citer", "Expliquer", "Donner", "Qu'est-ce", "Quel", "Quelle", "Quels", "Quelles", "Quand", "Où", "Qui", "Comment", "Pourquoi", "Combien")


def lire_yaml_simple(chemin):
    data = {}
    for ligne in Path(chemin).read_text(encoding="utf-8").splitlines():
        if not ligne.strip() or ligne.lstrip().startswith("#"):
            continue
        if ":" in ligne and not ligne.startswith((" ", "\t", "-")):
            cle, val = ligne.split(":", 1)
            data[cle.strip()] = val.strip().strip('"').strip("'")
    return data


def urls_de_sources():
    urls = set()
    for ligne in SOURCES_YAML.read_text(encoding="utf-8").splitlines():
        m = re.search(r"(https?://\S+)", ligne)
        if m:
            urls.add(m.group(1))
    return urls


def tester_url(url):
    req = urllib.request.Request(url, headers={"User-Agent": "flashcards-web-add-card/1.0"})
    with urllib.request.urlopen(req, timeout=15) as rep:
        return rep.status


def lire_deck(slug):
    chemin = DATA_DIR / f"{slug}.js"
    texte = chemin.read_text(encoding="utf-8")
    marqueur = f"window.FLASHCARDS_DECKS['{slug}'] = "
    debut = texte.index(marqueur) + len(marqueur)
    fin = texte.rindex("};")
    return json.loads(texte[debut:fin]), chemin


def ecrire_deck(slug, deck, chemin):
    corps = json.dumps(deck, ensure_ascii=False, indent=2)
    contenu = (
        f"// Jeu de cartes « {deck.get('sujet', slug)} » — cartes validées.\n"
        "window.FLASHCARDS_DECKS = window.FLASHCARDS_DECKS || {};\n"
        f"window.FLASHCARDS_DECKS['{slug}'] = " + corps + ";\n"
    )
    chemin.write_text(contenu, encoding="utf-8")


def main(argv):
    if len(argv) < 3:
        print(__doc__)
        return 1
    slug, carte_yaml = argv[1], argv[2]
    c = lire_yaml_simple(carte_yaml)
    erreurs = []
    url = c.get("source_url", "")
    if not url:
        print("REFUS : carte sans source (source_url requis).")
        return 1
    if url not in urls_de_sources():
        erreurs.append(f"URL absente de sources.yaml : {url}")
    try:
        code = tester_url(url)
        if code not in (200, 202):
            erreurs.append(f"HTTP {code} (attendu 200/202) pour {url}")
        else:
            print(f"URL testée OK (HTTP {code}, le {date.today().isoformat()}) : {url}")
    except Exception as e:
        erreurs.append(f"URL injoignable : {type(e).__name__} {e}")
    q = c.get("question", "").strip()
    if not (q.endswith("?") or q.startswith(VERBES)):
        erreurs.append("Question non conforme (finissant par « ? » ou consigne en français).")
    a = c.get("answer", "")
    if not (20 <= len(a) <= 300):
        erreurs.append(f"Réponse de {len(a)} caractères (20-300 requis).")
    if erreurs:
        print("REFUS :")
        for e in erreurs:
            print(" -", e)
        return 1
    deck, chemin = lire_deck(slug)
    deck["cartes"].append({
        "question": q,
        "answer": a,
        "source": {
            "titre": c.get("source_titre", ""),
            "titre_original": c.get("titre_original", c.get("source_titre", "")),
            "langue_origine": c.get("langue_origine", "fr"),
            "url": url,
            "date": c.get("source_date", date.today().isoformat()),
        },
        "statut": "valide",
        "relecteur": "",
        "date_validation": date.today().isoformat(),
    })
    ecrire_deck(slug, deck, chemin)
    print(f"Carte ajoutée à data/{slug}.js ({len(deck['cartes'])} cartes au total).")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
