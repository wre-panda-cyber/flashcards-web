#!/usr/bin/env python3
"""Génère des BROUILLONS de cartes à partir de sources ouvertes.

Bibliothèque standard uniquement (aucun paquet externe, aucune clé API).

- Lit sources.yaml (format simplifié : une clé par sujet, lignes « - https://... »).
- Pour chaque source : récupère titre, lien, date de récupération et un COURT
  EXTRAIT (300 caractères max). Aucun texte intégral n'est stocké.
- Écrit UNIQUEMENT dans drafts/<sujet>.json : chaque brouillon porte
  "statut": "a-relire". Aucun écrit dans data/ — data/ ne contient que des
  cartes validées (voir tools/valider.py).
- Rapport local (non versionné, voir .gitignore) : tools/dernier_rapport.txt.
  Les sources en échec y sont listées sans bloquer les autres.

Usage : python3 tools/update_sources.py
"""

import json
import re
import sys
import urllib.request
from datetime import datetime, timezone
from html import unescape
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SOURCES_YAML = ROOT / "sources.yaml"
DRAFTS_DIR = ROOT / "drafts"
RAPPORT = ROOT / "tools" / "dernier_rapport.txt"

USER_AGENT = "flashcards-web-source-checker/1.0 (contact: local)"
TIMEOUT = 20
MAX_OCTETS = 300_000
TAILLE_EXTRAIT = 300

SUJETS = {
    "nis2": "NIS2",
    "iso27001": "ISO 27001",
    "droit-francais": "Droit français",
    "droit-international": "Droit international",
    "geopolitique": "Géopolitique",
    "guerre-economique": "Guerre économique",
}


def lire_sources(chemin):
    sources = {}
    sujet = None
    for ligne in chemin.read_text(encoding="utf-8").splitlines():
        if not ligne.strip() or ligne.lstrip().startswith("#"):
            continue
        if not ligne.startswith((" ", "\t")) and ligne.rstrip().endswith(":"):
            sujet = ligne.split(":", 1)[0].strip()
            sources.setdefault(sujet, [])
        elif ligne.lstrip().startswith("- ") and sujet:
            url = ligne.lstrip()[2:].strip()
            url = re.split(r"\s+#", url)[0].strip()  # commentaire inline « # testée OK le … »
            if url:
                sources[sujet].append(url)
    return sources


def fetch(url):
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=TIMEOUT) as rep:
        octets = rep.read(MAX_OCTETS)
        charset = rep.headers.get_content_charset() or "utf-8"
    return octets.decode(charset, errors="replace"), rep.status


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


def construire_brouillon(url, html, statut_http):
    titre = extraire_titre(html) or url
    texte = nettoyer_texte(html)
    extrait = texte[:TAILLE_EXTRAIT].strip()
    if extrait and len(texte) > TAILLE_EXTRAIT:
        extrait += "…"
    return {
        "titre": titre,
        "url": url,
        "date_recuperation": datetime.now(timezone.utc).date().isoformat(),
        "extrait": extrait or "(aucun extrait disponible — consulter la source)",
        "http": statut_http,
        "statut": "a-relire",
    }


def main():
    if not SOURCES_YAML.exists():
        print(f"sources.yaml introuvable : {SOURCES_YAML}", file=sys.stderr)
        return 1
    sources = lire_sources(SOURCES_YAML)
    DRAFTS_DIR.mkdir(exist_ok=True)
    echecs = []
    for sujet, urls in sources.items():
        brouillons = []
        for url in urls:
            try:
                html, statut = fetch(url)
                brouillons.append(construire_brouillon(url, html, statut))
                print(f"OK    [{sujet}] HTTP {statut} {url}")
            except Exception as err:
                echecs.append((sujet, url, f"{type(err).__name__}: {err}"))
                print(f"ECHEC [{sujet}] {url} -> {type(err).__name__}: {err}")
        chemin = DRAFTS_DIR / f"{sujet}.json"
        chemin.write_text(
            json.dumps(
                {"sujet": SUJETS.get(sujet, sujet), "brouillons": brouillons},
                ensure_ascii=False, indent=2,
            )
            + "\n",
            encoding="utf-8",
        )
        print(f"      -> {len(brouillons)} brouillon(s) dans {chemin.relative_to(ROOT)} (statut a-relire)")
    lignes = [
        f"Rapport du {datetime.now(timezone.utc).isoformat(timespec='seconds')}",
        f"Sources en échec : {len(echecs)}",
    ]
    for sujet, url, err in echecs:
        lignes.append(f"- [{sujet}] {url} -> {err}")
    RAPPORT.write_text("\n".join(lignes) + "\n", encoding="utf-8")
    print(f"\n{len(echecs)} source(s) en échec (rapport local : {RAPPORT.relative_to(ROOT)})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
