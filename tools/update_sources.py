#!/usr/bin/env python3
"""Met à jour les jeux de cartes data/<sujet>.js à partir de sources ouvertes.

Bibliothèque standard uniquement (aucun paquet externe, aucune clé API).

- Lit la liste des sources dans sources.yaml (format YAML simplifié :
  une clé par sujet, suivie de lignes « - https://... »).
- Pour chaque source : récupère le titre, une date (métadonnées ou texte) et
  un COURT EXTRAIT du contenu. Aucun texte intégral n'est stocké.
- Écrit data/<sujet>.js : chaque carte porte sa source citée (titre, URL, date).
  Aucune carte n'est écrite sans source.

Usage : python3 tools/update_sources.py
Rapport : affiche les sources en échec à la fin et les écrit dans
tools/dernier_rapport.txt.
"""

import json
import re
import sys
import urllib.request
from datetime import date, datetime, timezone
from html import unescape
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SOURCES_YAML = ROOT / "sources.yaml"
DATA_DIR = ROOT / "data"
RAPPORT = ROOT / "tools" / "dernier_rapport.txt"

USER_AGENT = "flashcards-web-source-checker/1.0 (contact: local)"
TIMEOUT = 20
MAX_OCTETS = 300_000
TAILLE_EXTRAIT = 240

SUJETS = {
    "nis2": "NIS2",
    "iso27001": "ISO 27001",
    "droit-francais": "Droit français",
    "droit-international": "Droit international",
    "geopolitique": "Géopolitique",
    "guerre-economique": "Guerre économique",
}


def lire_sources(chemin):
    """Parse le YAML simplifié : {sujet: [url, ...]}."""
    sources = {}
    sujet = None
    for ligne in chemin.read_text(encoding="utf-8").splitlines():
        if not ligne.strip() or ligne.lstrip().startswith("#"):
            continue
        if not ligne.startswith((" ", "\t")) and ligne.rstrip().endswith(":"):
            sujet = ligne.split(":", 1)[0].strip()
            sources.setdefault(sujet, [])
        elif ligne.lstrip().startswith("- ") and sujet:
            sources[sujet].append(ligne.lstrip()[2:].strip())
    return sources


def fetch(url):
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=TIMEOUT) as rep:
        octets = rep.read(MAX_OCTETS)
        charset = rep.headers.get_content_charset() or "utf-8"
    return octets.decode(charset, errors="replace")


def nettoyer_texte(html):
    texte = re.sub(r"(?is)<(script|style|noscript)[^>]*>.*?</\1>", " ", html)
    texte = re.sub(r"(?s)<[^>]+>", " ", texte)
    texte = unescape(texte)
    return re.sub(r"\s+", " ", texte).strip()


def extraire_titre(html):
    m = re.search(r"(?is)<title[^>]*>(.*?)</title>", html)
    if m:
        return re.sub(r"\s+", " ", unescape(m.group(1))).strip()
    m = re.search(r'(?is)<meta[^>]+property=["\']og:title["\'][^>]+content=["\']([^"\']+)', html)
    return unescape(m.group(1)).strip() if m else ""


def extraire_date(html, texte):
    motifs = [
        r'(?is)<meta[^>]+(?:property|name)=["\'](?:article:published_time|date|dc\.date|dc\.date\.issued)["\'][^>]+content=["\']([^"\']+)',
        r"(\d{4}-\d{2}-\d{2})",
        r"(\d{2}/\d{2}/\d{4})",
    ]
    for motif in motifs:
        m = re.search(motif, html if motif.startswith("(?is)<meta") else texte)
        if m:
            brut = m.group(1)
            for fmt in ("%Y-%m-%d", "%d/%m/%Y"):
                try:
                    return datetime.strptime( brut, fmt).date().isoformat()
                except ValueError:
                    pass
            return brut
    return ""


def construire_carte(url, html):
    titre = extraire_titre(html) or url
    texte = nettoyer_texte(html)
    extrait = texte[:TAILLE_EXTRAIT].strip()
    if extrait:
        extrait += "…" if len(texte) > TAILLE_EXTRAIT else ""
    return {
        "question": titre,
        "answer": extrait or "(aucun extrait disponible — consulter la source)",
        "source": {
            "titre": titre,
            "url": url,
            "date": extraire_date(html, texte),
        },
    }


def ecrire_deck(sujet, nom, cartes):
    DATA_DIR.mkdir(exist_ok=True)
    chemin = DATA_DIR / f"{sujet}.js"
    deck = {"sujet": nom, "cartes": cartes}
    corps = json.dumps(deck, ensure_ascii=False, indent=2)
    contenu = (
        "// Jeu de cartes « " + nom + " » — chaque carte cite sa source.\n"
        "// Généré par tools/update_sources.py le "
        + date.today().isoformat()
        + " à partir de sources.yaml. Ne pas éditer à la main.\n"
        "window.FLASHCARDS_DECKS = window.FLASHCARDS_DECKS || {};\n"
        "window.FLASHCARDS_DECKS['" + sujet + "'] = " + corps + ";\n"
    )
    chemin.write_text(contenu, encoding="utf-8")
    return chemin


def main():
    if not SOURCES_YAML.exists():
        print(f"sources.yaml introuvable : {SOURCES_YAML}", file=sys.stderr)
        return 1
    sources = lire_sources(SOURCES_YAML)
    echecs = []
    for sujet, urls in sources.items():
        nom = SUJETS.get(sujet, sujet)
        cartes = []
        for url in urls:
            try:
                html = fetch(url)
                cartes.append(construire_carte(url, html))
                print(f"OK    [{sujet}] {url}")
            except Exception as err:
                echecs.append((sujet, url, f"{type(err).__name__}: {err}"))
                print(f"ECHEC [{sujet}] {url} -> {type(err).__name__}: {err}")
        if cartes:
            chemin = ecrire_deck(sujet, nom, cartes)
            print(f"      -> {len(cartes)} carte(s) écrites dans {chemin.relative_to(ROOT)}")
    lignes = [
        f"Rapport du {datetime.now(timezone.utc).isoformat(timespec='seconds')}",
        f"Sources en échec : {len(echecs)}",
    ]
    for sujet, url, err in echecs:
        lignes.append(f"- [{sujet}] {url} -> {err}")
    RAPPORT.write_text("\n".join(lignes) + "\n", encoding="utf-8")
    print(f"\n{len(echecs)} source(s) en échec (voir {RAPPORT.relative_to(ROOT)})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
