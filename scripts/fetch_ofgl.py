"""
Finances des EPCI à fiscalité propre — comptes consolidés (OFGL).

Source : Observatoire des finances et de la gestion publique locales, jeu
         « ofgl-base-gfp-consolidee » (budget principal + budgets annexes) sur data.ofgl.fr.
         Les comptes consolidés sont retenus parce que les EPCI ne logent pas les mêmes services
         au même endroit (déchets, eau, assainissement en budget annexe ou non).

         La population DGF vient du jeu « dotations-communes » (critères de répartition des
         dotations, DGCL) : somme des populations DGF des communes, par EPCI de l'exercice. Elle
         ajoute à la population INSEE un habitant par résidence secondaire (et par place de
         caravane des aires d'accueil) : elle sert de second dénominateur pour les déchets.

Sorties (data/processed/, format long, même schéma que epci_insee.csv)
  - epci_finances.csv : 1 ligne = 1 EPCI × 1 exercice × 1 agrégat, en euros par habitant
                        (population totale de l'OFGL)
  - epci_finances_meta.json : date d'extraction (mise à jour quand le contenu change de taille)
  - epci_population_dgf.csv : 1 ligne = 1 EPCI × 1 exercice, mesure DGF.POP (habitants)

Usage : python scripts/fetch_ofgl.py
"""
from datetime import date
from pathlib import Path
import io
import json
import sys

import pandas as pd
import requests

JEU = "ofgl-base-gfp-consolidee"
EXPORT = f"https://data.ofgl.fr/api/explore/v2.1/catalog/datasets/{JEU}/exports/csv"
EXPORT_DGF = "https://data.ofgl.fr/api/explore/v2.1/catalog/datasets/dotations-communes/exports/csv"
PREMIER_EXERCICE = 2021
RACINE = Path(__file__).resolve().parent.parent
OUT = RACINE / "data" / "processed"
SIREN_NCPA = "200065563"

# code court -> libellé exact de l'agrégat OFGL
AGREGATS = {
    "DRF": "Dépenses de fonctionnement",
    "RRF": "Recettes de fonctionnement",
    "PERS": "Frais de personnel",
    "IMPOTS": "Impôts et taxes",
    "EQUIP": "Dépenses d'équipement",
    "EPARGNE": "Epargne brute",
    "DETTE": "Encours de dette",
}


def main() -> int:
    print(f"Finances des EPCI (OFGL, {JEU})")
    liste = ",".join('"' + a.replace('"', '\\"') + '"' for a in AGREGATS.values())
    params = {"select": "exer,siren,agregat,euros_par_habitant",
              "where": f"year(exer)>={PREMIER_EXERCICE} and agregat in ({liste})",
              "delimiter": ";"}
    r = requests.get(EXPORT, params=params, timeout=300,
                     headers={"User-Agent": "observatoire-ncpa (GitHub Actions)"})
    r.raise_for_status()
    d = pd.read_csv(io.StringIO(r.content.decode("utf-8-sig")), sep=";", dtype={"siren": str, "exer": str})
    if d.empty or not {"exer", "siren", "agregat", "euros_par_habitant"} <= set(d.columns):
        print(f"ERREUR : export inattendu, colonnes {list(d.columns)}")
        return 1
    code = {v: k for k, v in AGREGATS.items()}
    d["id_mesure"] = "OFGL." + d["agregat"].map(code)
    d["periode"] = d["exer"].str[:4]
    if d.duplicated(["siren", "id_mesure", "periode"]).any():
        print("ERREUR : plusieurs valeurs pour un même EPCI, agrégat et exercice")
        return 1
    out = (d.rename(columns={"siren": "code_geo", "euros_par_habitant": "valeur"})
             .assign(niveau_geo="EPCI", statut_obs="", statut_conf="")
             [["code_geo", "niveau_geo", "id_mesure", "periode", "valeur", "statut_obs", "statut_conf"]]
             .sort_values(["id_mesure", "periode", "code_geo"]))
    if SIREN_NCPA not in set(out["code_geo"]):
        print("ERREUR : NCPA absente des comptes OFGL")
        return 1
    OUT.mkdir(parents=True, exist_ok=True)
    out.to_csv(OUT / "epci_finances.csv", index=False, lineterminator="\n")
    meta = OUT / "epci_finances_meta.json"
    ancien = json.loads(meta.read_text(encoding="utf-8")) if meta.exists() else {}
    if ancien.get("nb_lignes") != len(out) or not ancien.get("date_extraction"):
        meta.write_text(json.dumps({"source": f"https://data.ofgl.fr/explore/dataset/{JEU}/",
                                    "date_extraction": date.today().isoformat(), "nb_lignes": int(len(out))},
                                   ensure_ascii=False, indent=2), encoding="utf-8")
    couverture = out.groupby("periode")["code_geo"].nunique()
    print("  EPCI par exercice : " + ", ".join(f"{p} {n}" for p, n in couverture.items()))
    print(f"  epci_finances.csv  {len(out)} lignes, {out['id_mesure'].nunique()} agrégats")
    return population_dgf()


def population_dgf() -> int:
    """Population DGF des EPCI : somme des populations DGF de leurs communes, par exercice."""
    params = {"select": "exercice,siren_epci,sum(valeur) as valeur",
              "where": f'variable="Population DGF" and year(exercice)>={PREMIER_EXERCICE}',
              "group_by": "exercice,siren_epci", "delimiter": ";"}
    r = requests.get(EXPORT_DGF, params=params, timeout=300,
                     headers={"User-Agent": "observatoire-ncpa (GitHub Actions)"})
    r.raise_for_status()
    d = pd.read_csv(io.StringIO(r.content.decode("utf-8-sig")), sep=";", dtype={"siren_epci": str, "exercice": str})
    if d.empty or not {"exercice", "siren_epci", "valeur"} <= set(d.columns):
        print(f"ERREUR : export de population DGF inattendu, colonnes {list(d.columns)}")
        return 1
    d = d[d.siren_epci.str.fullmatch(r"\d{9}", na=False) & (d.valeur > 0)]
    out = (d.assign(code_geo=d.siren_epci, niveau_geo="EPCI", id_mesure="DGF.POP", periode=d.exercice.str[:4],
                    statut_obs="", statut_conf="")
             [["code_geo", "niveau_geo", "id_mesure", "periode", "valeur", "statut_obs", "statut_conf"]]
             .sort_values(["periode", "code_geo"]))
    if out.duplicated(["code_geo", "periode"]).any() or SIREN_NCPA not in set(out.code_geo):
        print("ERREUR : population DGF en double ou NCPA absente")
        return 1
    out.to_csv(OUT / "epci_population_dgf.csv", index=False, lineterminator="\n")
    print(f"  epci_population_dgf.csv  {len(out)} lignes, exercices {out.periode.min()}–{out.periode.max()}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
