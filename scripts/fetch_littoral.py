"""
Communes soumises à la loi Littoral (loi du 3 janvier 1986).

Source : Observatoire des territoires (ANCT), d'après DGALN - SIDAUH,
         fiche « Loi littoral : classement des communes ».
         https://www.observatoire-des-territoires.gouv.fr/loi-littoral-classement-des-communes
Géographie : communes au 1er janvier de l'année indiquée dans NIVGEO. La monter avec le COG.

Sortie (data/processed/)
  - communes_littoral.csv : 1 ligne par commune concernée (code INSEE, nom)

Usage : python scripts/fetch_littoral.py
        python scripts/fetch_littoral.py --local typo_loilitt.xlsx
"""
from pathlib import Path
import argparse
import io
import sys

import pandas as pd
import requests

NIVGEO = "com2026"
URL = ("https://www.observatoire-des-territoires.gouv.fr/outils/cartographie-interactive/api/v1/"
       f"functions/GC_API_download.php?type=stat&nivgeo={NIVGEO}&dataset=typo_loilitt&indic=loilitt_simp")
RACINE = Path(__file__).resolve().parent.parent
OUT = RACINE / "data" / "processed"
CONCERNEE = "C"          # NC = non concernée
MINIMUM_ATTENDU = 1000   # un peu plus de 1 100 communes en 2026


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--local", help="classeur typo_loilitt.xlsx déjà téléchargé")
    args = ap.parse_args()

    print(f"Communes de la loi Littoral (ANCT, {NIVGEO})")
    if args.local:
        contenu = Path(args.local).read_bytes()
    else:
        r = requests.get(URL, timeout=120, headers={"User-Agent": "observatoire-ncpa (GitHub Actions)"})
        r.raise_for_status()
        contenu = r.content
    # En-tête du classeur ANCT : 4 lignes de titre, puis codgeo / libgeo / loilitt_simp
    d = pd.read_excel(io.BytesIO(contenu), sheet_name="Data", header=4, dtype=str)
    if not {"codgeo", "libgeo", "loilitt_simp"} <= set(d.columns):
        print(f"ERREUR : colonnes inattendues {list(d.columns)}")
        return 1
    c = (d[d["loilitt_simp"].str.strip() == CONCERNEE]
         .rename(columns={"codgeo": "code_insee", "libgeo": "nom_commune"})
         [["code_insee", "nom_commune"]].sort_values("code_insee"))
    if len(c) < MINIMUM_ATTENDU:
        print(f"ERREUR : {len(c)} communes seulement, structure à vérifier")
        return 1
    OUT.mkdir(parents=True, exist_ok=True)
    c.to_csv(OUT / "communes_littoral.csv", index=False, lineterminator="\n")
    print(f"  communes_littoral.csv  {len(c)} communes concernées")
    return 0


if __name__ == "__main__":
    sys.exit(main())
