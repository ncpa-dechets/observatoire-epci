"""
Contours simplifiés des EPCI pour la carte de l'espace « Parmi les territoires ».

Source : Etalab, contours administratifs (d'après IGN Admin Express), généralisation à 1 000 m.
         https://etalab-datasets.geo.data.gouv.fr/contours-administratifs/
Millésime figé ci-dessous : le monter avec le référentiel EPCI (fetch_epci.py), en janvier.

Sortie (data/processed/)
  - epci_contours.geojson    : une entité par EPCI, propriété unique « s » (SIREN),
                               coordonnées arrondies à 4 décimales (≈ 10 m)
  - regions_contours.geojson : une entité par région, propriété unique « r » (code INSEE),
                               même généralisation que les EPCI pour que les limites coïncident

Usage : python scripts/fetch_contours_epci.py
        python scripts/fetch_contours_epci.py --local epci-1000m.geojson.gz [--local-regions regions-1000m.geojson.gz]
"""
from pathlib import Path
import argparse
import gzip
import json
import sys

import requests

MILLESIME = "2025"
BASE = f"https://etalab-datasets.geo.data.gouv.fr/contours-administratifs/{MILLESIME}/geojson"
URL = f"{BASE}/epci-1000m.geojson.gz"
URL_REGIONS = f"{BASE}/regions-1000m.geojson.gz"
RACINE = Path(__file__).resolve().parent.parent
OUT = RACINE / "data" / "processed" / "epci_contours.geojson"
OUT_REGIONS = RACINE / "data" / "processed" / "regions_contours.geojson"
SIREN_NCPA = "200065563"
POIDS_MAX = 2_000_000   # au-delà, revoir le choix d'embarquer les contours dans le fichier HTML


def arrondi(c):
    return [arrondi(x) for x in c] if isinstance(c[0], list) else [round(c[0], 4), round(c[1], 4)]


def charger(url: str, local: str | None) -> dict:
    if local:
        brut = Path(local).read_bytes()
    else:
        r = requests.get(url, timeout=120, headers={"User-Agent": "observatoire-ncpa (GitHub Actions)"})
        r.raise_for_status()
        brut = r.content
    try:
        brut = gzip.decompress(brut)
    except OSError:
        pass  # déjà décompressé par le serveur
    return json.loads(brut)


def entites(d: dict, cle: str) -> list:
    return [{"type": "Feature", "properties": {cle: f["properties"]["code"]},
             "geometry": {"type": f["geometry"]["type"], "coordinates": arrondi(f["geometry"]["coordinates"])}}
            for f in d["features"] if f.get("geometry")]


def ecrire(chemin: Path, liste: list) -> str:
    texte = json.dumps({"type": "FeatureCollection", "features": liste}, separators=(",", ":"))
    chemin.write_text(texte, encoding="utf-8")
    return texte


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--local", help="fichier epci-1000m.geojson.gz déjà téléchargé")
    ap.add_argument("--local-regions", help="fichier regions-1000m.geojson.gz déjà téléchargé")
    args = ap.parse_args()
    print(f"Contours des EPCI et des régions (Etalab {MILLESIME}, 1 000 m)")
    epci = entites(charger(URL, args.local), "s")
    if not any(f["properties"]["s"] == SIREN_NCPA for f in epci):
        print("ERREUR : NCPA absente des contours")
        return 1
    texte = ecrire(OUT, epci)
    print(f"  epci_contours.geojson     {len(epci)} EPCI, {len(texte) / 1e6:.2f} Mo")
    if len(texte) > POIDS_MAX:
        print("  ATTENTION : contours volumineux, envisager un chargement à la demande")

    regions = entites(charger(URL_REGIONS, args.local_regions), "r")
    if len(regions) < 13:
        print(f"ERREUR : {len(regions)} régions seulement dans les contours")
        return 1
    texte = ecrire(OUT_REGIONS, regions)
    print(f"  regions_contours.geojson  {len(regions)} régions, {len(texte) / 1e6:.2f} Mo")
    return 0


if __name__ == "__main__":
    sys.exit(main())
