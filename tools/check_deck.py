#!/usr/bin/env python3
"""Rapport par sujet : cartes validées, sources, origines, langues.

Bibliothèque standard uniquement. Lit data/*.js via node (évaluation sûre en sandbox).

Usage : python3 tools/check_deck.py
"""

import json
import subprocess
import sys
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data"

DUMP = """
const fs = require('fs'), vm = require('vm'), path = require('path');
const out = {};
for (const f of fs.readdirSync(process.argv[1]).filter(x => x.endsWith('.js'))) {
  const sandbox = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(process.argv[1], f), 'utf8'), sandbox);
  Object.assign(out, sandbox.window.FLASHCARDS_DECKS || {});
}
console.log(JSON.stringify(out));
"""


def main():
    decks = json.loads(subprocess.run(
        ["node", "-e", DUMP, str(DATA_DIR)], capture_output=True, text=True, check=True
    ).stdout)
    total = 0
    for slug in sorted(decks):
        deck = decks[slug]
        cartes = deck.get("cartes", [])
        origines = Counter(c.get("source", {}).get("url", "?") for c in cartes)
        langues = Counter(c.get("source", {}).get("langue_origine", "?") for c in cartes)
        sans_source = sum(1 for c in cartes if not c.get("source", {}).get("url"))
        part_max = max(origines.values()) / len(cartes) * 100 if cartes else 0
        total += len(cartes)
        print(f"== {slug} ({deck.get('sujet', slug)}) : {len(cartes)} cartes"
              f" | sans source: {sans_source} | part max d'une même source: {part_max:.0f}%")
        print(f"   langues: {dict(langues)}")
        for url, n in origines.most_common():
            print(f"   {n:2d}x {url}")
    print(f"\nTOTAL: {total} cartes sur {len(decks)} sujets")
    return 0


if __name__ == "__main__":
    sys.exit(main())
