"""
Contours simplifiés des EPCI pour la carte de l'espace « Parmi les territoires ».

Source : Etalab, contours administratifs (d'après IGN Admin Express), généralisation à 1 000 m.
         https://etalab-datasets.geo.data.gouv.fr/contours-administratifs/
Millésime figé ci-dessous : le monter avec le référentiel EPCI (fetch_epci.py), en janvier.

Sortie (data/processed/)
  - epci_contours.geojson : une entité par EPCI, propriété unique « s » (SIREN),
                            coordonnées arrondies à 4 décimales (≈ 10 m)

Usage : python scripts/fetch_contours_epci.py
        python scripts/fetch_contours_epci.py --local epci-1000m.geojson.gz
"""
from pathlib import Path
import argparse
import gzip
import json
import sys

import requests

MILLESIME = "2025"
URL = f"https://etalab-datasets.geo.data.gouv.fr/contours-administratifs/{MILLESIME}/geojson/epci-1000m.geojson.gz"
RACINE = Path(__file__).resolve().parent.parent
OUT = RACINE / "data" / "processed" / "epci_contours.geojson"
SIREN_NCPA = "200065563"
POIDS_MAX = 2_000_000   # au-delà, revoir le choix d'embarquer les contours dans le fichier HTML


def arrondi(c):
    return [arrondi(x) for x in c] if isinstance(c[0], list) else [round(c[0], 4), round(c[1], 4)]


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--local", help="fichier epci-1000m.geojson.gz déjà téléchargé")
    args = ap.parse_args()
    print(f"Contours des EPCI (Etalab {MILLESIME}, 1 000 m)")
    if args.local:
        brut = Path(args.local).read_bytes()
    else:
        r = requests.get(URL, timeout=120, headers={"User-Agent": "observatoire-ncpa (GitHub Actions)"})
        r.raise_for_status()
        brut = r.content
    try:
        brut = gzip.decompress(brut)
    except OSError:
        pass  # déjà décompressé par le serveur
    d = json.loads(brut)
    entites = [{"type": "Feature", "properties": {"s": f["properties"]["code"]},
                "geometry": {"type": f["geometry"]["type"], "coordinates": arrondi(f["geometry"]["coordinates"])}}
               for f in d["features"] if f.get("geometry")]
    if not any(f["properties"]["s"] == SIREN_NCPA for f in entites):
        print("ERREUR : NCPA absente des contours")
        return 1
    texte = json.dumps({"type": "FeatureCollection", "features": entites}, separators=(",", ":"))
    OUT.write_text(texte, encoding="utf-8")
    print(f"  epci_contours.geojson  {len(entites)} EPCI, {len(texte) / 1e6:.2f} Mo")
    if len(texte) > POIDS_MAX:
        print("  ATTENTION : contours volumineux, envisager un chargement à la demande")
    return 0


if __name__ == "__main__":
    sys.exit(main())
